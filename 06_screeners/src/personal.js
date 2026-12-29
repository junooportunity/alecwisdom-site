import { all, check, id, json, one, run, stmt, str } from "./common.js";

const enc = new TextEncoder();
const dec = new TextDecoder();

async function aesKey(secret) {
  const hash = await crypto.subtle.digest("SHA-256", enc.encode(secret));
  return crypto.subtle.importKey("raw", hash, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

export async function encryptSecret(secret, plaintext) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await aesKey(secret);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(plaintext));
  return {
    iv: btoa(String.fromCharCode(...iv)),
    ciphertext: btoa(String.fromCharCode(...new Uint8Array(ct))),
  };
}

export async function decryptSecret(secret, ciphertext, ivB64) {
  const iv = Uint8Array.from(atob(ivB64), (ch) => ch.charCodeAt(0));
  const ct = Uint8Array.from(atob(ciphertext), (ch) => ch.charCodeAt(0));
  const key = await aesKey(secret);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
  return dec.decode(pt);
}

function isSimpleFinHost(hostname) {
  const h = (hostname || "").toLowerCase();
  return h === "simplefin.org" || h.endsWith(".simplefin.org");
}

function inferInstitution(acc) {
  const orgName = String(acc.org?.name || "").trim();
  const orgDomain = String(acc.org?.domain || "").trim().toLowerCase();
  const name = String(acc.name || "").trim();
  const hay = (orgName + " " + orgDomain + " " + name).toLowerCase();
  if (hay.includes("chase")) return "Chase";
  if (hay.includes("citi")) return "Citi";
  if (hay.includes("u.s. bank") || hay.includes("usbank") || hay.includes("us bank")) return "U.S. Bank";
  if (hay.includes("fidelity")) return "Fidelity";
  if (hay.includes("amex") || hay.includes("american express")) return "Amex";
  if (hay.includes("bank of america") || hay.includes("bofa")) return "Bank of America";
  if (hay.includes("capital one")) return "Capital One";
  if (hay.includes("discover")) return "Discover";
  if (hay.includes("wells fargo")) return "Wells Fargo";
  if (hay.includes("ally")) return "Ally";
  if (hay.includes("sofi")) return "SoFi";
  if (hay.includes("schwab")) return "Schwab";
  if (hay.includes("vanguard")) return "Vanguard";
  if (orgName) return orgName.slice(0, 60);
  if (orgDomain) return orgDomain.replace(/^www\./, "").split(".")[0].toUpperCase();
  return "Bank";
}

function cleanAccountName(raw) {
  return String(raw || "")
    .replace(/[®™]/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/\s*Card-(\d{4})\s*\(\1\)/i, " ($1)")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export function classifySimpleFinAccount(acc) {
  const name = String(acc.name || "");
  const org = String(acc.org?.name || "");
  const label = (name + " " + org).toLowerCase();
  const rawBal = Number(acc.balance) || 0;
  const rawAvail = acc["available-balance"];
  const hasAvail =
    rawAvail !== undefined &&
    rawAvail !== null &&
    rawAvail !== "" &&
    Number.isFinite(Number(rawAvail));
  const availBal = hasAvail ? Number(rawAvail) : rawBal;

  if (/403\s*\(?b\)?|401\s*\(?k\)?|\bira\b|roth|retire|pension|457/i.test(label)) {
    return { kind: "retirement", balance: round2(Math.abs(rawBal)) };
  }
  if (
    /credit|card|sapphire|freedom|slate|amex|american express|citi\b|discover|mastercard|visa|loan|mortgage|auto loan|student loan|line of credit|klarna/i.test(
      label,
    )
  ) {
    // SimpleFIN typically reports credit card balances as negative; store debt as positive owed (never use available-balance which is credit limit)
    return { kind: "debt", balance: round2(rawBal < 0 ? Math.abs(rawBal) : rawBal) };
  }
  if (/brokerage|individual|spaxx|voo|vanguard|schwab|fidelity|e\*?trade|robinhood|alpaca|invest|taxable/i.test(label)) {
    return { kind: "investment", balance: round2(rawBal) };
  }
  if (rawBal < 0 && !hasAvail) {
    return { kind: "debt", balance: round2(Math.abs(rawBal)) };
  }
  // For checking/savings cash accounts, prefer available-balance so pending deposits/debits reflect immediately
  return { kind: "cash", balance: round2(availBal) };
}

function classifySimpleFinTx(tx, accountKind) {
  let desc = String(tx.payee || tx.description || tx.memo || "").trim();
  const rawAmt = Number(tx.amount) || 0;
  if (/^monos pros monon\b/i.test(desc)) {
    desc = "Monos Pros Monon";
  } else if (
    rawAmt > 0 &&
    accountKind !== "debt" &&
    /(certificate of origin\s+cook children|cook children'?s\s+payroll|\bpayroll\b)/i.test(desc)
  ) {
    desc = "Payroll";
  }
  const isPayment =
    /payment thank you|autopay|online payment|credit crd|chase card|citi card|card payment|epay/i.test(desc);
  const isTransfer =
    /transfer|zelle|venmo|internal xfer|ach transfer|fidelity|vanguard|voo|monos pros monon/i.test(desc);
  const isLlc =
    /filmfreeway|adobe|cloudflare|blackmagic|b&h|adorama|lensrentals|sag-aftra|dropbox|resend|backblaze|frame\.io|davinci|stripe|openai|anthropic|google cloud|namecheap|squarespace|mubi|criterion/i.test(
      desc,
    );

  let kind = "expense";
  if (isPayment) kind = "debt_payment";
  else if (accountKind === "investment" || /fidelity|voo|vanguard|alpaca/i.test(desc)) kind = "investment";
  else if (isTransfer) kind = "transfer";
  else if (rawAmt > 0) kind = accountKind === "debt" ? "debt_payment" : "income";
  else kind = "expense";

  let category = "General";
  if (isLlc) category = "Film / Studio";
  else if (kind === "income") category = "Income";
  else if (kind === "transfer") category = "Transfer";
  else if (kind === "debt_payment") category = "Debt Payment";
  else if (kind === "investment") category = "Investing";
  else if (/grocery|whole foods|heb|kroger|trader joe|central market|tom thumb|walmart|target/i.test(desc)) category = "Groceries";
  else if (/coffee|starbucks|chick-fil-a|chipotle|uber eats|doordash|restaurant|cafe|taco|burger|pizza/i.test(desc)) category = "Dining";
  else if (/shell|exxon|chevron|buc-ee|fuel|gas|uber|lyft|parking|toll|ntta/i.test(desc)) category = "Transport";
  else if (/gym|fitness|equinox|lifetime|pharmacy|cvs|walgreens|health/i.test(desc)) category = "Health";
  else if (/rent|electric|oncor|at&t|verizon|internet|water|insurance|geico|progressive/i.test(desc)) category = "Bills";
  else if (/netflix|spotify|apple\.com|amazon|youtube|hulu|claude|chatgpt/i.test(desc)) category = "Subscriptions";

  return {
    kind,
    entity: isLlc ? "llc" : "personal",
    category,
    deductible: isLlc ? 1 : 0,
    merchant: desc.slice(0, 120),
  };
}

async function getSimpleFinAccessUrl(c) {
  if (c.env.SIMPLEFIN_ACCESS_URL) {
    return { url: c.env.SIMPLEFIN_ACCESS_URL, updated: c.now, source: "env" };
  }
  const row = await one(
    c,
    "SELECT ciphertext, iv, updated FROM personal_secrets WHERE key='simplefin_access_url'",
  );
  if (!row) return null;
  try {
    const url = await decryptSecret(c.env.SECRET, row.ciphertext, row.iv);
    return { url, updated: row.updated, source: "d1" };
  } catch {
    return null;
  }
}

async function syncSimpleFin(c, days = 60) {
  const cred = await getSimpleFinAccessUrl(c);
  if (!cred) {
    return { connected: false, reason: "SimpleFIN not connected yet." };
  }
  let parsed;
  try {
    parsed = new URL(cred.url);
  } catch {
    return { connected: false, reason: "Invalid SimpleFIN access URL." };
  }
  check(parsed.protocol === "https:" && isSimpleFinHost(parsed.hostname), 400, "Invalid SimpleFIN host.");

  const user = decodeURIComponent(parsed.username || "");
  const pass = decodeURIComponent(parsed.password || "");
  parsed.username = "";
  parsed.password = "";
  const base = parsed.toString().replace(/\/$/, "");
  const totalDays = Math.max(7, Math.min(365, Number(days) || 60));
  const authHeader = "Basic " + btoa(`${user}:${pass}`);
  const windowDays = 60;
  const chunks = [];
  for (let offset = 0; offset < totalDays; offset += windowDays) {
    const endDaysAgo = offset;
    const startDaysAgo = Math.min(totalDays, offset + windowDays);
    chunks.push({
      startEpoch: Math.floor((c.now - startDaysAgo * 86400000) / 1000),
      endEpoch: endDaysAgo > 0 ? Math.floor((c.now - endDaysAgo * 86400000) / 1000) : null,
    });
  }

  let sfAccounts = [];
  const txByAcc = new Map();
  const errlist = [];

  for (let ci = 0; ci < chunks.length; ci++) {
    const ch = chunks[ci];
    const params = `version=2&start-date=${ch.startEpoch}${ch.endEpoch ? `&end-date=${ch.endEpoch}` : ""}&pending=1`;
    const res = await fetch(`${base}/accounts?${params}`, {
      headers: {
        Authorization: authHeader,
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      if (ci === 0) {
        const txt = await res.text().catch(() => "");
        return {
          connected: true,
          ok: false,
          reason: `SimpleFIN HTTP ${res.status}: ${txt.slice(0, 160)}`,
        };
      }
      break;
    }
    const payload = await res.json();
    const accs = Array.isArray(payload.accounts) ? payload.accounts : [];
    if (Array.isArray(payload.errlist)) errlist.push(...payload.errlist);
    if (ci === 0) sfAccounts = accs;

    let chunkTxFound = 0;
    for (const acc of accs) {
      const k = String(acc.id || "");
      const list = txByAcc.get(k) || [];
      const txs = Array.isArray(acc.transactions) ? acc.transactions : [];
      chunkTxFound += txs.length;
      for (const tx of txs) list.push(tx);
      txByAcc.set(k, list);
    }
    // Stop backfilling further once an older 60-day window has no transactions
    if (ci > 0 && chunkTxFound === 0) break;
  }

  const existingRows = await all(c, "SELECT id, name, kind, institution, apr, credit_limit, notes FROM fin_accounts");
  const existingMap = new Map(existingRows.map((r) => [r.id, r]));

  const statements = [];
  let txCount = 0;

  // Replace stale Aug 2026 seeded placeholders once live SimpleFIN accounts arrive
  // Keep Fidelity 403(b) manual row unless SimpleFIN actually returns a Fidelity retirement account
  if (sfAccounts.length > 0) {
    const hasSfRetire = sfAccounts.some((a) => classifySimpleFinAccount(a).kind === "retirement");
    const placeholders = [
      "acc_cash_main",
      "acc_fid_voo",
      "acc_chase_3003",
      "acc_chase_3842",
      "acc_citi_7994",
      ...(hasSfRetire ? ["acc_403b"] : []),
    ];
    for (const pid of placeholders) {
      if (existingMap.has(pid)) {
        statements.push(stmt(c, "DELETE FROM fin_accounts WHERE id=? AND sync_source='manual'", pid));
      }
    }
  }

  for (const acc of sfAccounts) {
    const accId = "sf_" + String(acc.id || id()).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
    const classified = classifySimpleFinAccount(acc);
    const prev = existingMap.get(accId);
    const kind = prev?.kind || classified.kind;
    const balance =
      kind === "debt"
        ? round2(Math.abs(Number(acc.balance) || 0))
        : classified.balance;
    const rawOrg = inferInstitution(acc);
    const orgName =
      rawOrg === "Bank" && prev?.institution && prev.institution !== "SimpleFIN"
        ? prev.institution
        : rawOrg;
    const rawName = cleanAccountName(acc.name || orgName);
    const accName =
      /^credit card\b/i.test(rawName) && prev?.name && !/^credit card\b/i.test(prev.name)
        ? prev.name
        : rawName;
    const balDate = acc["balance-date"]
      ? chicagoDay(Number(acc["balance-date"]) * 1000)
      : chicagoDay(c.now);
    const ledgerBal = round2(Number(acc.balance) || 0);
    const hasAvail =
      acc["available-balance"] !== undefined &&
      acc["available-balance"] !== null &&
      acc["available-balance"] !== "" &&
      Number.isFinite(Number(acc["available-balance"]));
    const autoNote =
      kind === "cash" && hasAvail && Math.abs(balance - ledgerBal) >= 0.01
        ? `SimpleFIN · avail $${balance.toFixed(2)} (posted $${ledgerBal.toFixed(2)}) · ${balDate}`
        : `SimpleFIN · updated ${balDate}`;
    const nextNotes =
      prev?.notes && !/^SimpleFIN\b/i.test(prev.notes) ? prev.notes : autoNote;

    statements.push(
      stmt(
        c,
        `INSERT INTO fin_accounts (id,name,kind,institution,balance,apr,credit_limit,include_core,sync_source,notes,updated)
         VALUES (?,?,?,?,?,?,?,1,'simplefin',?,?)
         ON CONFLICT(id) DO UPDATE SET
           name=excluded.name, institution=excluded.institution, balance=excluded.balance,
           notes=excluded.notes, sync_source='simplefin', updated=excluded.updated`,
        accId,
        accName,
        kind,
        orgName,
        balance,
        prev?.apr || 0,
        prev?.credit_limit || 0,
        nextNotes,
        c.now,
      ),
    );

    const txs = txByAcc.get(String(acc.id || "")) || (Array.isArray(acc.transactions) ? acc.transactions : []);
    for (const tx of txs) {
      const amt = round2(Math.abs(Number(tx.amount) || 0));
      if (!Number.isFinite(amt) || amt <= 0) continue;
      const postedTs = Number(tx.posted || tx.transacted_at || 0);
      const day = postedTs > 0 ? chicagoDay(postedTs * 1000) : chicagoDay(c.now);
      const rawKey = `${accId}:${tx.id || `${day}:${tx.amount}:${tx.description || ""}`}`;
      const hashBuf = await crypto.subtle.digest("SHA-256", enc.encode(rawKey));
      const txHash = Array.from(new Uint8Array(hashBuf).slice(0, 10))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      const txId = "sftx_" + txHash;
      const info = classifySimpleFinTx(tx, kind);

      statements.push(
        stmt(
          c,
          `INSERT INTO fin_transactions (id,day,amount,kind,entity,category,merchant,account,deductible,notes,created)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)
           ON CONFLICT(id) DO UPDATE SET
             day=excluded.day,
             notes=CASE WHEN fin_transactions.notes LIKE '%SimpleFIN%' THEN excluded.notes ELSE fin_transactions.notes END`,
          txId,
          day,
          amt,
          info.kind,
          info.entity,
          info.category,
          info.merchant,
          accName,
          info.deductible,
          tx.pending ? "Pending · SimpleFIN" : "SimpleFIN",
          postedTs > 0 ? postedTs * 1000 : c.now,
        ),
      );
      txCount++;
    }
  }

  // Execute in chunks of 50 statements for D1 batch safety
  for (let i = 0; i < statements.length; i += 50) {
    await c.env.DB.batch(statements.slice(i, i + 50));
  }

  const freshAccounts = await all(c, "SELECT * FROM fin_accounts ORDER BY kind, name");
  const totals = await saveTodaySnapshot(c, freshAccounts);
  return {
    connected: true,
    ok: true,
    accountsSynced: sfAccounts.length,
    transactionsProcessed: txCount,
    errlist,
    totals,
    syncedAt: c.now,
  };
}

async function getSecretVal(c, key) {
  const row = await one(
    c,
    "SELECT ciphertext, iv, updated FROM personal_secrets WHERE key=?",
    key,
  );
  if (!row) return null;
  try {
    return {
      value: await decryptSecret(c.env.SECRET, row.ciphertext, row.iv),
      updated: row.updated,
    };
  } catch {
    return null;
  }
}

async function setSecretVal(c, key, plaintext) {
  const encrypted = await encryptSecret(c.env.SECRET, plaintext);
  await run(
    c,
    `INSERT INTO personal_secrets (key,ciphertext,iv,updated)
     VALUES (?,?,?,?)
     ON CONFLICT(key) DO UPDATE SET ciphertext=excluded.ciphertext, iv=excluded.iv, updated=excluded.updated`,
    key,
    encrypted.ciphertext,
    encrypted.iv,
    c.now,
  );
}

async function getStripeKey(c) {
  if (c.env.STRIPE_API_KEY) return { value: c.env.STRIPE_API_KEY, updated: c.now, source: "env" };
  const s = await getSecretVal(c, "stripe_api_key");
  return s ? { ...s, source: "d1" } : null;
}

async function syncStripe(c) {
  const cred = await getStripeKey(c);
  if (!cred) return { connected: false, reason: "Stripe not connected." };
  const headers = {
    Authorization: "Basic " + btoa(cred.value + ":"),
    Accept: "application/json",
  };
  try {
    const [balRes, txRes] = await Promise.all([
      fetch("https://api.stripe.com/v1/balance", { headers }),
      fetch("https://api.stripe.com/v1/balance_transactions?limit=50", { headers }),
    ]);
    if (!balRes.ok) {
      return { connected: true, ok: false, reason: `Stripe HTTP ${balRes.status}` };
    }
    const bal = await balRes.json();
    const avail = (bal.available || [])
      .filter((x) => x.currency === "usd")
      .reduce((s, x) => s + (Number(x.amount) || 0), 0) / 100;
    const pending = (bal.pending || [])
      .filter((x) => x.currency === "usd")
      .reduce((s, x) => s + (Number(x.amount) || 0), 0) / 100;
    const totalUsd = round2(avail + pending);

    const statements = [
      stmt(
        c,
        `INSERT INTO fin_accounts (id,name,kind,institution,balance,apr,credit_limit,include_core,sync_source,notes,updated)
         VALUES ('acc_stripe','Stripe · Monos Pros Monon','cash','Stripe',?,0,0,1,'stripe',?,?)
         ON CONFLICT(id) DO UPDATE SET
           balance=excluded.balance, notes=excluded.notes, sync_source='stripe', updated=excluded.updated`,
        totalUsd,
        `Available $${avail.toFixed(2)} · Pending $${pending.toFixed(2)}`,
        c.now,
      ),
    ];

    let txCount = 0;
    if (txRes.ok) {
      const txPayload = await txRes.json();
      for (const tx of txPayload.data || []) {
        const net = round2((Number(tx.net) || 0) / 100);
        if (net === 0) continue;
        const day = chicagoDay((Number(tx.created) || Math.floor(c.now / 1000)) * 1000);
        const isPayout = tx.type === "payout";
        const isCharge = tx.type === "charge" || tx.type === "payment";
        const kind = isPayout ? "transfer" : isCharge ? "income" : net < 0 ? "expense" : "income";
        statements.push(
          stmt(
            c,
            `INSERT OR IGNORE INTO fin_transactions (id,day,amount,kind,entity,category,merchant,account,deductible,notes,created)
             VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
            "st_" + String(tx.id || id()).slice(0, 40),
            day,
            round2(Math.abs(net)),
            kind,
            "llc",
            isPayout ? "Payout" : "Stripe Revenue",
            String(tx.description || `Stripe ${tx.type || "tx"}`).slice(0, 120),
            "Stripe · Monos Pros Monon",
            0,
            "Stripe",
            (Number(tx.created) || Math.floor(c.now / 1000)) * 1000,
          ),
        );
        txCount++;
      }
    }

    for (let i = 0; i < statements.length; i += 50) {
      await c.env.DB.batch(statements.slice(i, i + 50));
    }
    const freshAccounts = await all(c, "SELECT * FROM fin_accounts ORDER BY kind, name");
    const totals = await saveTodaySnapshot(c, freshAccounts);
    return {
      connected: true,
      ok: true,
      available: round2(avail),
      pending: round2(pending),
      balance: totalUsd,
      transactionsProcessed: txCount,
      totals,
      syncedAt: c.now,
    };
  } catch (err) {
    return { connected: true, ok: false, reason: err?.message || "Unable to reach Stripe API." };
  }
}

const MONTHS_MAP = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4,
  may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12,
};

function parseDateHeadingLine(line) {
  const s = String(line || "").replace(/\u000b/g, "").trim();
  const m = s.match(/^([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/);
  if (m) {
    const mon = MONTHS_MAP[m[1].toLowerCase()];
    if (mon) {
      return `${m[3]}-${String(mon).padStart(2, "0")}-${String(Number(m[2])).padStart(2, "0")}`;
    }
  }
  const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slash) {
    const yr = slash[3].length === 2 ? "20" + slash[3] : slash[3];
    return `${yr}-${String(Number(slash[1])).padStart(2, "0")}-${String(Number(slash[2])).padStart(2, "0")}`;
  }
  return null;
}

export function parseJournalDocText(rawText) {
  const lines = String(rawText || "").replace(/\r\n/g, "\n").replace(/\u000b/g, "\n").split("\n");
  const entries = [];
  let curDay = null;
  let curTime = "";
  let buf = [];

  const flush = () => {
    const body = buf.join("\n").replace(/^\s+|\s+$/g, "");
    if (curDay && body) {
      entries.push({ day: curDay, entry_time: curTime || "", body });
    }
    buf = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const parsedDay = parseDateHeadingLine(trimmed);
    if (parsedDay) {
      flush();
      curDay = parsedDay;
      curTime = "";
      continue;
    }
    if (curDay && /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i.test(trimmed)) {
      continue;
    }
    const tm = trimmed.match(/^(\d{1,2}:\d{2}\s*(?:am|pm))$/i);
    if (curDay && tm) {
      flush();
      curTime = tm[1].toLowerCase().replace(/\s+/g, " ");
      continue;
    }
    if (curDay) {
      buf.push(rawLine.replace(/^\t+/, ""));
    }
  }
  flush();
  return entries;
}

function normEntryFingerprint(day, entryTime, body) {
  const cleanBody = String(body || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .slice(0, 96);
  const cleanTime = String(entryTime || "").replace(/\s+/g, "").toLowerCase();
  return `${day}|${cleanTime}|${cleanBody}`;
}

async function getJournalBridge(c) {
  if (c.env.JOURNAL_DOC_WEBHOOK && c.env.JOURNAL_DOC_SECRET) {
    return {
      webhookUrl: c.env.JOURNAL_DOC_WEBHOOK,
      secret: c.env.JOURNAL_DOC_SECRET,
      updated: c.now,
      source: "env",
    };
  }
  const s = await getSecretVal(c, "journal_doc_bridge");
  if (!s) return null;
  try {
    const parsed = JSON.parse(s.value);
    if (parsed?.webhookUrl && parsed?.secret) {
      return { ...parsed, updated: s.updated, source: "d1" };
    }
  } catch {}
  return null;
}

export function isAppsScriptUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      (u.hostname === "script.google.com" || u.hostname === "script.googleusercontent.com")
    );
  } catch {
    return false;
  }
}

export function validateAppsScriptRedirect(locationHeader, currentUrl) {
  if (!locationHeader || typeof locationHeader !== "string") return null;
  try {
    const resolved = new URL(locationHeader, currentUrl);
    return isAppsScriptUrl(resolved.toString()) ? resolved.toString() : null;
  } catch {
    return null;
  }
}

async function callJournalBridge(bridge, payload) {
  if (!isAppsScriptUrl(bridge.webhookUrl)) {
    throw new Error("Blocked invalid Google Doc bridge URL.");
  }
  let currentUrl = bridge.webhookUrl;
  let res = await fetch(currentUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ...payload, secret: bridge.secret }),
    redirect: "manual",
  });
  for (let hop = 0; hop < 4 && [301, 302, 303, 307, 308].includes(res.status); hop++) {
    const loc = res.headers.get("location");
    if (!loc) break;
    const safeLoc = validateAppsScriptRedirect(loc, currentUrl);
    if (!safeLoc) {
      throw new Error("Blocked Google Doc bridge redirect to untrusted host.");
    }
    currentUrl = safeLoc;
    res = await fetch(currentUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "manual",
    });
  }
  const text = await res.text();
  if (res.status === 401 || res.status === 403) {
    throw new Error(
      "Google returned 401 Unauthorized. In Apps Script click Deploy -> Manage deployments -> Edit -> set 'Who has access' to 'Anyone' (not 'Only myself'), then click Deploy.",
    );
  }
  if (!res.ok) {
    throw new Error(`Google Doc bridge HTTP ${res.status}: ${text.slice(0, 140)}`);
  }
  try {
    const parsed = JSON.parse(text);
    if (parsed.error) throw new Error(parsed.error);
    return parsed;
  } catch (err) {
    if (err.message && !err.message.includes("JSON")) throw err;
    throw new Error(
      "Google Doc bridge returned HTML instead of JSON. In Apps Script make sure 'Who has access' is set to 'Anyone' and deploy a new version.",
    );
  }
}

async function syncJournalDoc(c) {
  const bridge = await getJournalBridge(c);
  if (!bridge) return { connected: false, reason: "Google Doc two-way bridge not linked yet." };
  try {
    const res = await callJournalBridge(bridge, { action: "read" });
    const parsed = parseJournalDocText(res.text || "");
    const existing = await all(c, "SELECT id, day, entry_time, body, source, doc_id, created FROM journal_entries");
    const existingFp = new Set(existing.map((e) => normEntryFingerprint(e.day, e.entry_time, e.body)));
    const docFp = new Set(parsed.map((e) => normEntryFingerprint(e.day, e.entry_time, e.body)));

    // 1. Pull entries from Google Doc -> D1
    const statements = [];
    let imported = 0;
    let removed = 0;
    for (let i = 0; i < parsed.length; i++) {
      const e = parsed[i];
      const fp = normEntryFingerprint(e.day, e.entry_time, e.body);
      if (existingFp.has(fp)) continue;
      const hashBuf = await crypto.subtle.digest("SHA-256", enc.encode(fp));
      const hashHex = Array.from(new Uint8Array(hashBuf).slice(0, 10))
        .map((x) => x.toString(16).padStart(2, "0"))
        .join("");
      const baseTs = Date.parse(e.day + "T12:00:00Z") || c.now;
      statements.push(
        stmt(
          c,
          `INSERT OR IGNORE INTO journal_entries (id,day,entry_time,body,source,doc_id,created)
           VALUES (?,?,?,?,?,?,?)`,
          "jdoc_" + hashHex,
          e.day,
          e.entry_time,
          e.body,
          "Journal #6 - 30 Years Old",
          "16P9-Xe1VC1QFTTzkiM-ASy4DHt4PQAffgelW01hztJA",
          baseTs + i,
        ),
      );
      existingFp.add(fp);
      imported++;
    }
    // Prune entries deleted/edited out of active Journal #6 (only if doc read returned valid entries)
    if (parsed.length >= 20) {
      for (const e of existing) {
        if (
          e.doc_id === "16P9-Xe1VC1QFTTzkiM-ASy4DHt4PQAffgelW01hztJA" &&
          e.source === "Journal #6 - 30 Years Old" &&
          !docFp.has(normEntryFingerprint(e.day, e.entry_time, e.body))
        ) {
          statements.push(stmt(c, "DELETE FROM journal_entries WHERE id=?", e.id));
          removed++;
        }
      }
    }
    for (let i = 0; i < statements.length; i += 50) {
      await c.env.DB.batch(statements.slice(i, i + 50));
    }

    // 2. Reconcile Admin-authored entries that already landed in the Google Doc,
    //    and push only genuinely unsynced ones (skip in-flight background pushes < 45s old)
    for (const e of existing) {
      if (
        (e.source === "Admin · Quick Entry" || e.source === "Admin · Syncing") &&
        docFp.has(normEntryFingerprint(e.day, e.entry_time, e.body))
      ) {
        await run(c, "UPDATE journal_entries SET source='Journal #6 - 30 Years Old' WHERE id=?", e.id);
      }
    }
    let pushed = 0;
    const staleSyncCutoff = c.now - 45000;
    const toPush = existing
      .filter((e) => {
        const isPending =
          e.source === "Admin · Quick Entry" ||
          (e.source === "Admin · Syncing" && (e.created || 0) < staleSyncCutoff);
        return isPending && !docFp.has(normEntryFingerprint(e.day, e.entry_time, e.body));
      })
      .sort((a, b) => a.day.localeCompare(b.day) || (a.created || 0) - (b.created || 0));
    for (const e of toPush.slice(0, 10)) {
      const fp = normEntryFingerprint(e.day, e.entry_time, e.body);
      await run(c, "UPDATE journal_entries SET source='Admin · Syncing' WHERE id=?", e.id);
      try {
        await callJournalBridge(bridge, {
          action: "append",
          day: e.day,
          entry_time: e.entry_time,
          body: e.body,
        });
        await run(c, "UPDATE journal_entries SET source='Journal #6 - 30 Years Old' WHERE id=?", e.id);
        docFp.add(fp);
        pushed++;
      } catch (pushErr) {
        await run(c, "UPDATE journal_entries SET source='Admin · Quick Entry' WHERE id=?", e.id);
        throw pushErr;
      }
    }

    return { connected: true, ok: true, imported, pushed, removed, docEntries: parsed.length, syncedAt: c.now };
  } catch (err) {
    return { connected: true, ok: false, reason: err?.message || "Unable to sync Google Doc." };
  }
}

const DEFAULT_JOURNAL_HABITS = [
  {
    id: "hab_workout",
    name: "Training & Gym",
    hint: "worked out, gym, lifted, weights, ran, treadmill, cardio, pushups, pullups, squats, deadlift, bench, kettlebell, chest day, leg day, back day, exercised, trained, boxing, biking, swam",
    pos: /\b(worked\s+out|working\s+out|went\s+to\s+the\s+gym|hit\s+the\s+gym|at\s+the\s+gym|gym\s+session|lifted|lifting(\s+weights)?|weights|went\s+(for|on)\s+a\s+run|ran\s+\d|jogged|treadmill|cardio|pushups?|pullups?|squats?|deadlifts?|bench(\s+press)?|kettlebell|chest\s+day|leg\s+day|back\s+day|arm\s+day|exercis(ed|ing)|workout\s+(today|this|was|felt)|trained\s+hard|boxing|biked|swam)\b/i,
    neg: /\b(did\s+not\s+(go\s+to\s+the\s+gym|work\s+out|lift|run|train)|didn['’]t\s+(go\s+to\s+the\s+gym|hit\s+the\s+gym|work\s+out|lift|run)|haven['’]t\s+(worked\s+out|been\s+to\s+the\s+gym|lifted)|not\s+going\s+to\s+the\s+gym|need\s+to\s+(work\s+out|hit\s+the\s+gym|go\s+to\s+the\s+gym)|start\s+working\s+out|should\s+work\s+out|want\s+to\s+work\s+out|skip(ped)?\s+(the\s+)?gym|missed\s+(the\s+)?gym|no\s+(workout|gym)|closed\s+to\s+it|once\s+the\s+gym)\b/i,
  },
  {
    id: "hab_sleep",
    name: "Rested Sleep",
    hint: "slept well, slept great, slept spectacularly, good sleep, great sleep, sleep score, felt rested, woke up early, woke up at 5/6/7am, got out of bed early, lights out early, without listening to a podcast",
    pos: /\b(slept\s+(really\s+|pretty\s+|very\s+|super\s+|so\s+)?(well|great|good|spectacularly|solidly|deeply)|good\s+sleep|great\s+sleep|sleep\s+score|consistently\s+sleeping\s+well|felt\s+rested|well\s+rested|woke\s+up\s+(early|refreshed|at\s+[4567]:|around\s+[4567]:|before\s+7)|got\s+out\s+of\s+bed\s+at\s+[567]:|fell\s+asleep\s+(fast|easily|quickly)|without\s+listening\s+to\s+a\s+podcast|full\s+8\s+hours)\b/i,
    neg: /\b(did\s+not\s+sleep|didn['’]t\s+sleep|bad\s+sleep|terrible\s+sleep|poor\s+sleep|barely\s+slept|couldn['’]t\s+sleep|awful\s+sleep)\b/i,
  },
  {
    id: "hab_writing",
    name: "Writing",
    hint: "wrote, drafted, outlined, rewrote, screenplay, script, pages, scene, dialogue, treatment, logline, chapter, book, essay, henosis, jewel, groundwater, knox city, used auto, whispers, ousia, golden arrow, poimandres, long dark home, anamnesis",
    pos: /\b(wrote\s+(a|the|some|another|more|out|\d+)|drafted|outlined|rewrote|pages\s+(written|done|today)|beat\s+sheet|treatment|logline|worked\s+on\s+(the\s+|a\s+|my\s+)?(script|screenplay|book|story|feature|draft|outline|henosis|jewel|groundwater|knox\s+city|used\s+auto|whispers|ousia|golden\s+arrow|poimandres|long\s+dark\s+home|anamnesis)|finished\s+(a\s+|the\s+)?(scene|chapter|draft|act|script|screenplay|outline)|writing\s+(a\s+|the\s+|my\s+)?(script|scene|feature|book|story|pages|dialogue|session))\b/i,
    neg: /\b(did\s+not\s+write|didn['’]t\s+write|haven['’]t\s+written|need\s+to\s+write|want\s+to\s+write|looking\s+forward\s+to\s+writing|intended\s+on\s+writing|start\s+writing\s+again|last\s+(year|summer|month|week)\s+I\s+.*wrote)\b/i,
  },
  {
    id: "hab_film",
    name: "Filmmaking",
    hint: "edited, editing, rough cut, fine cut, picture lock, graded, regraded, color grade, VFX, sound mix, sound design, foley, render, exported, DaVinci, Resolve, ProRes, DCP, festival, FilmFreeway, screener, submitted, filmed, shoot day, on set, casting, rehearsal, call sheet",
    pos: /\b(edited|editing|rough\s+cut|fine\s+cut|picture\s+lock|regrad(ed|ing)|graded|color\s+grade|vfx\s+(shot|work|done|pass)|sound\s+(mix|design|edit)|foley|adr\b|render(ed|ing)|exported|davinci|resolve|prores|dcp\b|festival(s)?|filmfreeway|screener(s)?|submitted\s+to|filmed|shoot\s+day|on\s+set|location\s+scout|rehearsal|casting|call\s+sheet|daily\s+sides)\b/i,
    neg: /\b(need\s+to\s+(regrade|fix)|have\s+to\s+fix|can['’]t\s+forget|tomorrow\.?$)\b/i,
  },
  {
    id: "hab_build",
    name: "Building & Tech",
    hint: "vibe coding, coding, coded, programming, website, built, shipped, deployed, worker, Aletheia, Techne, Eidolon, Phos, Eikon, Tonos, MCP, Playwright, Cloudflare, SimpleFIN, Alpaca, Stripe, plugin, OFX, shader, Metal, Blender, Python, workflow",
    pos: /\b(vibe\s+cod(ing|ed)|coding|coded|programming|website|built\b|shipped|deployed|aletheia|techne|eidolon|phos|eikon|tonos|mcp\b|playwright|cloudflare|simplefin|alpaca|stripe|plugin|ofx\b|shader|blender|python|github|ai\s+video|image\s+to\s+video)\b/i,
    neg: null,
  },
  {
    id: "hab_recovery",
    name: "Sauna & Recovery",
    hint: "sauna, steam room, cold shower, cold plunge, ice bath, sunlight, got some sun, walked, went for a walk, hike, trail, outdoors, stretched, stretching, mobility, foam roll, massage, electrolytes",
    pos: /\b(sauna|steam\s+room|cold\s+shower|cold\s+plunge|ice\s+bath|got\s+some\s+sun|sunlight|sunbath(ed|ing)|walked\s+(a\s+mile|\d|around|outside)|went\s+(for|on)\s+a\s+walk|hike(d|ing)?|trail\b|stretched|stretching|mobility|foam\s+roll|massage|electrolytes)\b/i,
    neg: /\b(did\s+not|didn['’]t|need\s+to|want\s+to|haven['’]t)\b/i,
  },
  {
    id: "hab_stillness",
    name: "Stillness & Fasting",
    hint: "prayed, praying, prayer, meditated, meditation, church, mass, scripture, silence, stillness, solitude, breathwork, contemplation, fasted, fasting, OMAD, intermittent fast, gratitude",
    pos: /\b(prayed|praying|prayer|meditated|meditating|meditation|went\s+to\s+church|mass\b|scripture|silence\s+is|sat\s+in\s+silence|stillness|breathwork|contemplat(ed|ing|ion)|fast(ed|ing)|omad\b|intermittent\s+fast)\b/i,
    neg: /\b(did\s+not|didn['’]t|need\s+to\s+(pray|meditate|fast)|haven['’]t\s+(prayed|meditated|fasted))\b/i,
  },
  {
    id: "hab_study",
    name: "Reading & Cinema",
    hint: "finished reading, started reading, reading, read a book/chapter/pages/essay/novel/script, philosophy, Plotinus, Jung, Spinoza, Nietzsche, Dostoevsky, McCarthy, Tarkovsky, Bresson, Bergman, Malick, Criterion, MUBI, theater, cinema, watched a film/movie, rewatched",
    pos: /\b(finished\s+reading|started\s+reading|been\s+reading|reading\s+(a\s+|the\s+|this\s+|some\s+|more\s+)?(book|novel|script|chapter|essay|article|biography|philosophy|plotinus|jung|spinoza|nietzsche|dostoevsky|mccarthy)|read\s+(a\s+|the\s+|\d+\s+|some\s+|two\s+|three\s+)?(book|chapter|chapters|pages|essay|article|novel|script)|watched\s+(a\s+|the\s+)?(film|movie|documentary|short)|re-?watched|went\s+to\s+the\s+(theater|movies|cinema)|criterion|mubi|tarkovsky|bresson|bergman|malick)\b/i,
    neg: /\b(did\s+not\s+read|didn['’]t\s+read|haven['’]t\s+read|need\s+to\s+read|want\s+to\s+read|watched\s+(youtube|tiktok|the\s+game|nba|nfl))\b/i,
  },
  {
    id: "hab_outreach",
    name: "Outreach & Pitching",
    hint: "emailed, reached out, pitched, followed up, sent screener, pitch deck, producer, manager, agent, rep, distributor, programmer, executive, investor, press, meeting, call, zoom",
    pos: /\b(reached\s+out|followed\s+up|sent\s+(out\s+)?(a\s+|the\s+)?(screener|email|emails|pitch|deck|script|invite|query|epk)|emailed\s+(a\s+|the\s+)?(producer|manager|agent|rep|programmer|distributor|festival|exec|investor|press|actor|cast)|pitched|pitch\s+(deck|call|meeting)|met\s+with|had\s+a\s+(call|meeting|zoom)\s+with|outreach|cold\s+email|query\s+letter)\b/i,
    neg: /\b(did\s+not|didn['’]t|haven['’]t|need\s+to\s+(email|reach\s+out|follow\s+up|pitch)|should\s+reach\s+out)\b/i,
  },
  {
    id: "hab_nutrition",
    name: "Clean Eating",
    hint: "cooked, meal prep, steak, eggs, salmon, chicken, beef, protein, whole foods, clean eating, home-cooked, healthy meal, veggies, salad, hydrated, electrolytes, no sugar, no alcohol",
    pos: /\b(cooked\s+(dinner|lunch|breakfast|a\s+meal|steak|eggs|chicken|salmon|beef|at\s+home)|meal\s+prep(ped)?|ate\s+(clean|healthy|well|steak|eggs|salmon|protein)|high\s+protein|protein\s+shake|whole\s+foods|clean\s+eating|home-?cooked|healthy\s+(meal|dinner|lunch|breakfast)|no\s+(sugar|alcohol|junk)|cut\s+out\s+sugar|stayed\s+hydrated|drank\s+(a\s+lot\s+of\s+)?water)\b/i,
    neg: /\b(ate\s+(bad|terrible|junk|fast\s+food|too\s+much)|binged|fast\s+food|cheat\s+meal|didn['’]t\s+eat\s+well|ate\s+like\s+shit)\b/i,
  },
  {
    id: "hab_finance",
    name: "Financial Discipline",
    hint: "paid off, paid down, debt payment, budgeted, saved, invested, bought VOO, index fund, net worth, no-spend, reviewed finances, tax reserve, Alpaca, Fidelity, extra payment",
    pos: /\b(paid\s+(off|down)\s+(a\s+|the\s+|my\s+)?(card|debt|balance|chase|citi)|debt\s+payment|extra\s+payment|budget(ed|ing)?|invested|bought\s+(voo|shares|stock|etf|index)|put\s+money\s+(into|toward)|saved\s+\$?\d|no-?spend|reviewed\s+(my\s+)?(finances|budget|net\s+worth|accounts)|tax\s+reserve|financial\s+(plan|roadmap|discipline)|paid\s+my\s+(credit\s+)?card)\b/i,
    neg: /\b(overspent|blew\s+(money|the\s+budget)|impulse\s+(buy|purchase)|spent\s+too\s+much|bad\s+with\s+money)\b/i,
  },
  {
    id: "hab_family",
    name: "Family & Friends",
    hint: "mom, mother, dad, father, parents, brother, sister, family, friends, dinner with, lunch with, coffee with, hung out, caught up, called mom/dad, visited family",
    pos: /\b((dinner|lunch|breakfast|coffee|brunch|drinks)\s+with\s+(my\s+)?(mom|mother|dad|father|parents|family|brother|sister|friends?|buddies)|hung\s+out\s+with|caught\s+up\s+with|visited\s+(my\s+)?(mom|mother|dad|father|parents|family|brother|sister|friends?)|called\s+(my\s+)?(mom|mother|dad|father|parents|brother|sister)|talked\s+(with|to)\s+(my\s+)?(mom|mother|dad|father|parents|brother|sister|friend)|spent\s+time\s+with\s+(my\s+)?(family|parents|mom|dad|friends?)|with\s+my\s+(mother|father|mom|dad|parents|family))\b/i,
    neg: /\b(argued\s+with|fought\s+with|avoided|didn['’]t\s+call|need\s+to\s+call)\b/i,
  },
];

function buildHabitMatcher(habit) {
  const builtin = DEFAULT_JOURNAL_HABITS.find((d) => d.id === habit.id);
  const customCsv = String(habit.unit || "").trim();
  // Always use precision built-in regex unless user explicitly saved custom keywords ("custom:...")
  if (builtin && !customCsv.startsWith("custom:")) {
    return builtin;
  }
  const cleanCsv = customCsv.replace(/^custom:/i, "").trim();
  if (cleanCsv && cleanCsv.includes(",")) {
    const terms = cleanCsv
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length >= 2)
      .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (terms.length) {
      return {
        hint: cleanCsv,
        pos: new RegExp(`\\b(${terms.join("|")})\\b`, "i"),
        neg: builtin?.neg || null,
      };
    }
  }
  if (builtin) return builtin;
  const fallbackWord = String(habit.name || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return {
    hint: customCsv || habit.name,
    pos: fallbackWord.length ? new RegExp(`\\b(${fallbackWord.join("|")})\\b`, "i") : null,
    neg: null,
  };
}

function extractMatchSnippet(text, posRegex) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  const m = clean.match(posRegex);
  if (!m || m.index == null) return clean.slice(0, 110);
  const start = Math.max(0, m.index - 32);
  const end = Math.min(clean.length, m.index + m[0].length + 78);
  return (start > 0 ? "…" : "") + clean.slice(start, end).trim() + (end < clean.length ? "…" : "");
}

export function inferJournalHabits(habits, journalEntries, manualLogs, today) {
  const manualByKey = new Map();
  for (const l of manualLogs || []) {
    manualByKey.set(`${l.habit_id}|${l.day}`, l);
  }

  const entriesByDay = new Map();
  for (const e of journalEntries || []) {
    if (!entriesByDay.has(e.day)) entriesByDay.set(e.day, []);
    entriesByDay.get(e.day).push(e);
  }

  const start30 = addDays(today, -29);
  const start7 = addDays(today, -6);

  const enrichedHabits = habits.map((h) => {
    const matcher = buildHabitMatcher(h);
    const matchesByDay = new Map();
    const doneSet = new Set();

    for (const [d, dayEntries] of entriesByDay.entries()) {
      const manual = manualByKey.get(`${h.id}|${d}`);
      if (manual) {
        if (manual.done) {
          doneSet.add(d);
          matchesByDay.set(d, {
            day: d,
            entry_time: "Manual",
            snippet: "Manually logged",
            source: "manual",
          });
        }
        continue;
      }
      if (h.id === "hab_writing") {
        let matchedSentence = null;
        let matchedTime = "";
        let totalWords = 0;
        for (const e of dayEntries) {
          const txt = String(e.body || "").trim();
          totalWords += txt ? txt.split(/\s+/).length : 0;
          if (!matchedSentence && matcher.pos) {
            const sentences = txt.split(/(?<=[.!?\n])\s+/);
            for (const s of sentences) {
              if (matcher.pos.test(s) && !(matcher.neg && matcher.neg.test(s))) {
                matchedSentence = s;
                matchedTime = e.entry_time || "";
                break;
              }
            }
          }
        }
        if (matchedSentence || totalWords >= 40) {
          doneSet.add(d);
          matchesByDay.set(d, {
            day: d,
            entry_time: matchedTime || dayEntries[0]?.entry_time || "",
            snippet: matchedSentence
              ? extractMatchSnippet(matchedSentence, matcher.pos)
              : `${totalWords.toLocaleString("en-US")} words written (${dayEntries.length} ${dayEntries.length === 1 ? "entry" : "entries"})`,
            source: "journal",
          });
        }
        continue;
      }
      if (!matcher.pos) continue;
      for (const e of dayEntries) {
        const sentences = String(e.body || "").split(/(?<=[.!?\n])\s+/);
        let matchedSentence = null;
        for (const s of sentences) {
          if (matcher.pos.test(s) && !(matcher.neg && matcher.neg.test(s))) {
            matchedSentence = s;
            break;
          }
        }
        if (matchedSentence) {
          doneSet.add(d);
          matchesByDay.set(d, {
            day: d,
            entry_time: e.entry_time || "",
            snippet: extractMatchSnippet(matchedSentence, matcher.pos),
            source: "journal",
          });
          break;
        }
      }
    }

    // Also include manual-only days without journal entries
    for (const l of manualLogs || []) {
      if (l.habit_id !== h.id || !l.done || doneSet.has(l.day)) continue;
      doneSet.add(l.day);
      matchesByDay.set(l.day, {
        day: l.day,
        entry_time: "Manual",
        snippet: "Manually logged",
        source: "manual",
      });
    }

    const recentMatches = Array.from(matchesByDay.values())
      .sort((a, b) => b.day.localeCompare(a.day))
      .slice(0, 20);

    let days30 = 0;
    let weekHits = 0;
    for (const d of doneSet) {
      if (d >= start30) days30++;
      if (d >= start7) weekHits++;
    }

    const last14 = [];
    for (let i = 13; i >= 0; i--) {
      const d = addDays(today, -i);
      last14.push({ day: d, done: doneSet.has(d) });
    }

    return {
      ...h,
      hint: matcher.hint,
      doneToday: doneSet.has(today),
      streak: computeStreak(doneSet, today),
      days30,
      days90: doneSet.size,
      weekHits,
      last14,
      latestMatch: recentMatches[0] || null,
      matches: recentMatches,
      doneSet,
    };
  });

  return { enrichedHabits, entriesByDay };
}

export async function scheduledPersonalSync(env) {
  const c = { env, now: Date.now() };
  try {
    await syncSimpleFin(c, 14).catch(() => {});
    await fetchAlpaca(c).catch(() => {});
    await syncStripe(c).catch(() => {});
    await syncJournalDoc(c).catch(() => {});
  } catch {}
}

function chicagoDay(ts = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(ts));
  const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${m.year}-${m.month}-${m.day}`;
}

function addDays(dayStr, delta) {
  const [y, m, d] = dayStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function isValidDay(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function computeTotals(accounts) {
  let cash = 0,
    investment = 0,
    retirement = 0,
    debt = 0,
    property = 0;
  for (const a of accounts) {
    const bal = Number(a.balance) || 0;
    if (a.kind === "cash") cash += bal;
    else if (a.kind === "investment") investment += bal;
    else if (a.kind === "retirement") retirement += bal;
    else if (a.kind === "debt") debt += bal;
    else if (a.kind === "property") property += bal;
  }
  const coreNw = cash + investment + retirement - debt;
  const combinedNw = coreNw + property;
  return {
    cash: round2(cash),
    investment: round2(investment),
    retirement: round2(retirement),
    debt: round2(debt),
    property: round2(property),
    coreNw: round2(coreNw),
    combinedNw: round2(combinedNw),
  };
}

export function buildRoadmapProjection(totals, rm) {
  const startAge = Number(rm.current_age) || 30;
  const targetAge = Math.max(startAge + 1, Number(rm.target_age) || 40);
  const years = Math.min(25, targetAge - startAge);
  const nowYear = Number(chicagoDay().slice(0, 4));
  const debtFreeDate = rm.debt_free_date || "2028-01-14";
  const debtFreeYear = Number(debtFreeDate.slice(0, 4)) || nowYear + 2;

  const baseInvReturn = Number(rm.return_base) || 0.07;
  const lowInvReturn = Number(rm.return_low) || 0.05;
  const highInvReturn = Number(rm.return_high) || 0.09;
  const cashYield = 0.03;
  const raise = Number(rm.annual_raise) || 0.03;
  const emergencyTarget = Number(rm.emergency_target) || 15000;
  const annualRetBase = (Number(rm.retirement_per_check) || 230.08) * 26;
  const annualPreDebtVoo = (Number(rm.off_check_voo) || 500) * 12;
  const annualPostDebtAlloc =
    ((Number(rm.post_debt_alloc) || 1350) + (Number(rm.off_check_voo) || 500)) * 13;
  const annualDebtPaydown = (Number(rm.debt_check_alloc) || 1800) * 13;

  function simulate(rate) {
    let cash = totals.cash;
    let inv = totals.investment;
    let ret = totals.retirement;
    let debt = totals.debt;
    const series = [
      {
        year: nowYear,
        age: startAge,
        phase: debt > 0 ? "Repair" : "Build",
        cash: round2(cash),
        investment: round2(inv),
        retirement: round2(ret),
        debt: round2(debt),
        coreNw: round2(cash + inv + ret - debt),
        combinedNw: round2(cash + inv + ret - debt + totals.property),
      },
    ];
    for (let i = 1; i <= years; i++) {
      const y = nowYear + i;
      const age = startAge + i;
      const raiseMult = Math.pow(1 + raise, Math.min(i, 5));
      const retContrib = annualRetBase * raiseMult;

      // Compound existing balances
      cash = cash * (1 + cashYield);
      inv = inv * (1 + rate);
      ret = ret * (1 + rate) + retContrib;

      let phase = "Compound";
      if (debt > 0) {
        phase = "Repair";
        const paid = Math.min(debt, annualDebtPaydown);
        debt = Math.max(0, debt - paid);
        const leftover = Math.max(0, annualDebtPaydown - paid);
        inv += annualPreDebtVoo + leftover * 0.7;
        cash += leftover * 0.3;
      } else {
        phase = i <= 4 ? "Build" : "Compound";
        const alloc = annualPostDebtAlloc * raiseMult;
        if (cash < emergencyTarget) {
          const topUp = Math.min(alloc, emergencyTarget - cash);
          cash += topUp;
          inv += Math.max(0, alloc - topUp);
        } else {
          inv += alloc;
        }
      }
      if (y === debtFreeYear && debt === 0 && i === 1) phase = "Debt-Free";

      const core = cash + inv + ret - debt;
      series.push({
        year: y,
        age,
        phase,
        cash: round2(cash),
        investment: round2(inv),
        retirement: round2(ret),
        debt: round2(debt),
        coreNw: round2(core),
        combinedNw: round2(core + totals.property),
      });
    }
    return series;
  }

  const low = simulate(lowInvReturn);
  const base = simulate(baseInvReturn);
  const high = simulate(highInvReturn);

  const age35Idx = Math.min(base.length - 1, Math.max(0, 35 - startAge));
  const endIdx = base.length - 1;
  return {
    rules: [
      `Debt first: clear high-APR cards by ${debtFreeDate}`,
      `Keep workplace 403(b) + match on ($${round2(rm.retirement_per_check)}/check)`,
      `Protect $${round2(rm.cash_floor).toLocaleString("en-US")} cash floor; build $${round2(rm.emergency_target).toLocaleString("en-US")} reserve post-debt`,
      `Invest freed cash flow ($${round2(rm.post_debt_alloc)} + $${round2(rm.off_check_voo)} alternating checks)`,
      `Route ${(raise * 100).toFixed(0)}% annual raises straight into investing`,
    ],
    checkpoints: {
      age35: {
        low: low[age35Idx].coreNw,
        base: base[age35Idx].coreNw,
        high: high[age35Idx].coreNw,
      },
      target: {
        age: targetAge,
        low: low[endIdx].coreNw,
        base: base[endIdx].coreNw,
        high: high[endIdx].coreNw,
        combinedBase: base[endIdx].combinedNw,
      },
    },
    series: base.map((b, idx) => ({
      ...b,
      lowCoreNw: low[idx].coreNw,
      highCoreNw: high[idx].coreNw,
    })),
  };
}

async function fetchAlpaca(c) {
  const key = c.env.ALPACA_API_KEY;
  const secret = c.env.ALPACA_SECRET_KEY;
  if (!key || !secret) {
    return { connected: false, reason: "Alpaca secrets not configured on Worker." };
  }
  const base =
    c.env.ALPACA_PAPER === "true"
      ? "https://paper-api.alpaca.markets"
      : "https://api.alpaca.markets";
  const headers = {
    "APCA-API-KEY-ID": key,
    "APCA-API-SECRET-KEY": secret,
    Accept: "application/json",
  };
  try {
    const [accRes, posRes] = await Promise.all([
      fetch(base + "/v2/account", { headers }),
      fetch(base + "/v2/positions", { headers }),
    ]);
    if (!accRes.ok) {
      return {
        connected: false,
        reason: `Alpaca account HTTP ${accRes.status}`,
      };
    }
    const acc = await accRes.json();
    const positionsRaw = posRes.ok ? await posRes.json() : [];
    const equity = Number(acc.equity) || 0;
    const lastEquity = Number(acc.last_equity) || equity;
    const dayPnl = round2(equity - lastEquity);
    const dayPnlPct = lastEquity > 0 ? round2((dayPnl / lastEquity) * 100) : 0;
    const cash = Number(acc.cash) || 0;
    const buyingPower = Number(acc.buying_power) || 0;
    const portfolioValue = Number(acc.portfolio_value) || equity;

    // Persist synced Alpaca equity into fin_accounts so Net Worth reflects live balance
    await run(
      c,
      `UPDATE fin_accounts SET balance=?, updated=? WHERE id='acc_alpaca' OR sync_source='alpaca'`,
      round2(equity),
      c.now,
    );

    const positions = Array.isArray(positionsRaw)
      ? positionsRaw.map((p) => ({
          symbol: p.symbol,
          qty: Number(p.qty) || 0,
          avgEntry: round2(p.avg_entry_price),
          currentPrice: round2(p.current_price),
          marketValue: round2(p.market_value),
          unrealizedPl: round2(p.unrealized_pl),
          unrealizedPlPct: round2((Number(p.unrealized_plpc) || 0) * 100),
          intradayPl: round2(p.unrealized_intraday_pl),
        }))
      : [];

    return {
      connected: true,
      paper: c.env.ALPACA_PAPER === "true",
      status: acc.status || "ACTIVE",
      equity: round2(equity),
      cash: round2(cash),
      buyingPower: round2(buyingPower),
      portfolioValue: round2(portfolioValue),
      dayPnl,
      dayPnlPct,
      positions,
      syncedAt: c.now,
    };
  } catch (err) {
    return {
      connected: false,
      reason: err?.message || "Unable to reach Alpaca API.",
    };
  }
}

async function saveTodaySnapshot(c, accounts) {
  const t = computeTotals(accounts);
  const today = chicagoDay(c.now);
  await run(
    c,
    `INSERT INTO fin_snapshots (day,cash,investment,retirement,debt,property,core_nw,combined_nw,updated)
     VALUES (?,?,?,?,?,?,?,?,?)
     ON CONFLICT(day) DO UPDATE SET
       cash=excluded.cash, investment=excluded.investment, retirement=excluded.retirement,
       debt=excluded.debt, property=excluded.property, core_nw=excluded.core_nw,
       combined_nw=excluded.combined_nw, updated=excluded.updated`,
    today,
    t.cash,
    t.investment,
    t.retirement,
    t.debt,
    t.property,
    t.coreNw,
    t.combinedNw,
    c.now,
  );
  return t;
}

function evaluateHabitDone(habit, val) {
  const n = Number(val) || 0;
  if (habit.kind === "binary") return n >= 1 ? 1 : 0;
  if (habit.direction === "at_most") return n >= 0 && n <= Number(habit.target) ? 1 : 0;
  if (habit.direction === "track") return n > 0 ? 1 : 0;
  return n >= Number(habit.target) ? 1 : 0;
}

function computeStreak(doneDaysSet, today) {
  let streak = 0;
  let cursor = doneDaysSet.has(today) ? today : addDays(today, -1);
  while (doneDaysSet.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export async function personalAdmin(c, action) {
  const b = c.body || {};
  const today = chicagoDay(c.now);

  if (action === "personal-simplefin-claim") {
    const rawToken = str(b.setupToken || "", 2000);
    let accessUrl = "";
    if (rawToken.startsWith("https://")) {
      accessUrl = rawToken;
    } else {
      let claimUrl = "";
      try {
        claimUrl = atob(rawToken.replace(/\s+/g, "")).trim();
      } catch {
        check(false, 400, "Invalid SimpleFIN setup token (must be Base64).");
      }
      let parsedClaim;
      try {
        parsedClaim = new URL(claimUrl);
      } catch {
        check(false, 400, "Decoded setup token is not a valid URL.");
      }
      check(
        parsedClaim.protocol === "https:" && isSimpleFinHost(parsedClaim.hostname),
        400,
        "Setup token must point to simplefin.org over HTTPS.",
      );
      const claimRes = await fetch(claimUrl, { method: "POST" });
      if (!claimRes.ok) {
        const msg = await claimRes.text().catch(() => "");
        check(
          false,
          400,
          `SimpleFIN rejected setup token (HTTP ${claimRes.status}${msg ? ": " + msg.slice(0, 120) : ""}). Generate a fresh setup token and try again.`,
        );
      }
      accessUrl = (await claimRes.text()).trim();
    }
    let parsedAccess;
    try {
      parsedAccess = new URL(accessUrl);
    } catch {
      check(false, 400, "SimpleFIN returned an invalid access URL.");
    }
    check(
      parsedAccess.protocol === "https:" && isSimpleFinHost(parsedAccess.hostname),
      400,
      "Invalid SimpleFIN access URL host.",
    );
    const encrypted = await encryptSecret(c.env.SECRET, accessUrl);
    await run(
      c,
      `INSERT INTO personal_secrets (key,ciphertext,iv,updated)
       VALUES ('simplefin_access_url',?,?,?)
       ON CONFLICT(key) DO UPDATE SET ciphertext=excluded.ciphertext, iv=excluded.iv, updated=excluded.updated`,
      encrypted.ciphertext,
      encrypted.iv,
      c.now,
    );
    const synced = await syncSimpleFin(c, 60);
    return json({ ok: true, simplefin: synced });
  }

  if (action === "personal-simplefin-sync") {
    const days = Math.max(7, Math.min(365, Number(b.days) || 365));
    const synced = await syncSimpleFin(c, days);
    return json({ ok: !!synced.ok, simplefin: synced });
  }

  if (action === "personal-simplefin-disconnect") {
    await run(c, "DELETE FROM personal_secrets WHERE key='simplefin_access_url'");
    return json({ ok: true });
  }

  if (action === "personal-stripe-connect") {
    const apiKey = str(b.apiKey || "", 200);
    check(
      apiKey.startsWith("rk_live_") || apiKey.startsWith("sk_live_") || apiKey.startsWith("rk_test_") || apiKey.startsWith("sk_test_"),
      400,
      "Enter a valid Stripe API key (rk_live_... or sk_live_...).",
    );
    await setSecretVal(c, "stripe_api_key", apiKey);
    const synced = await syncStripe(c);
    if (!synced.ok) {
      await run(c, "DELETE FROM personal_secrets WHERE key='stripe_api_key'");
      check(false, 400, synced.reason || "Stripe rejected that API key.");
    }
    return json({ ok: true, stripe: synced });
  }

  if (action === "personal-stripe-disconnect") {
    await run(c, "DELETE FROM personal_secrets WHERE key='stripe_api_key'");
    return json({ ok: true });
  }

  if (action === "personal-sync-all") {
    const earliest = await one(
      c,
      "SELECT MIN(day) AS d FROM fin_transactions WHERE notes LIKE '%SimpleFIN%'",
    );
    const cutoff120 = chicagoDay(c.now - 120 * 86400000);
    const sfDays = !earliest?.d || earliest.d > cutoff120 ? 365 : 60;
    const [sfSync, alpaca, stripe] = await Promise.all([
      syncSimpleFin(c, sfDays),
      fetchAlpaca(c),
      syncStripe(c),
    ]);
    return json({ ok: true, simplefin: sfSync, alpaca, stripe });
  }

  if (action === "personal-overview") {
    const syncAlpaca = b.syncAlpaca !== false;
    const forceBanks = b.syncBanks === true;
    const [sfCred, stripeCred, sfFreshRow, sfAttemptRow] = await Promise.all([
      getSimpleFinAccessUrl(c),
      getStripeKey(c),
      one(c, "SELECT MAX(updated) AS ts FROM fin_accounts WHERE sync_source='simplefin'"),
      one(c, "SELECT updated AS ts FROM daily_notes WHERE day='_sf_last_sync'"),
    ]);
    // Auto-sync SimpleFIN on portal open whenever data is > 15 min stale (rate-limit safe vs SimpleFIN's 24/day cap)
    const SF_STALE_MS = 15 * 60 * 1000;
    const lastSfTs = Math.max(Number(sfFreshRow?.ts) || 0, Number(sfAttemptRow?.ts) || 0);
    const shouldSyncSf = !!sfCred && (forceBanks || c.now - lastSfTs >= SF_STALE_MS);
    if (shouldSyncSf) {
      await run(
        c,
        `INSERT INTO daily_notes (day,note,mood,updated) VALUES ('_sf_last_sync','auto',0,?)
         ON CONFLICT(day) DO UPDATE SET updated=excluded.updated`,
        c.now,
      ).catch(() => {});
    }
    const [alpaca, sfSync, stripeSync] = await Promise.all([
      syncAlpaca ? fetchAlpaca(c) : Promise.resolve({ connected: false, skipped: true }),
      shouldSyncSf ? syncSimpleFin(c, forceBanks ? 60 : 14).catch((err) => ({ connected: true, ok: false, reason: err?.message || "Sync failed" })) : Promise.resolve(null),
      forceBanks ? syncStripe(c) : Promise.resolve(null),
    ]);

    const [accounts, roadmapRow, snapshots, txRows] = await Promise.all([
      all(c, "SELECT * FROM fin_accounts ORDER BY kind, name"),
      one(c, "SELECT * FROM fin_roadmap WHERE id=1"),
      all(c, "SELECT * FROM fin_snapshots ORDER BY day ASC LIMIT 120"),
      all(c, "SELECT * FROM fin_transactions ORDER BY day DESC, created DESC LIMIT 2000"),
    ]);

    const rm = roadmapRow || {
      current_age: 30,
      target_age: 40,
      debt_free_date: "2028-01-14",
      cash_floor: 3224,
      emergency_target: 15000,
      net_paycheck: 2229,
      retirement_per_check: 230.08,
      debt_check_alloc: 1800,
      post_debt_alloc: 1350,
      off_check_voo: 500,
      annual_raise: 0.03,
      tax_rate: 0.28,
      monthly_burn: 2200,
      return_low: 0.05,
      return_base: 0.07,
      return_high: 0.09,
    };

    const totals = computeTotals(accounts);
    const roadmap = buildRoadmapProjection(totals, rm);

    // 30d & YTD cashflow + LLC tax reserve
    const day30 = addDays(today, -30);
    const yearPrefix = today.slice(0, 4);
    let m30Income = 0,
      m30PersonalSpend = 0,
      m30LlcSpend = 0,
      ytdLlcIncome = 0,
      ytdLlcDeductible = 0,
      ytdPersonalSpend = 0;
    const categorySpend = {};

    for (const tx of txRows) {
      const amt = Math.abs(Number(tx.amount) || 0);
      const in30 = tx.day >= day30;
      const inYtd = tx.day.startsWith(yearPrefix);
      if (in30) {
        if (tx.kind === "income") m30Income += amt;
        else if (tx.kind === "expense") {
          if (tx.entity === "llc") m30LlcSpend += amt;
          else m30PersonalSpend += amt;
          const cat = tx.category || "General";
          categorySpend[cat] = round2((categorySpend[cat] || 0) + amt);
        }
      }
      if (inYtd) {
        if (tx.entity === "llc" && tx.kind === "income") ytdLlcIncome += amt;
        if ((tx.entity === "llc" || tx.deductible) && tx.kind === "expense")
          ytdLlcDeductible += amt;
        if (tx.entity === "personal" && tx.kind === "expense")
          ytdPersonalSpend += amt;
      }
    }

    const monthlyBurn =
      m30PersonalSpend > 250 ? round2(m30PersonalSpend) : Number(rm.monthly_burn) || 2200;
    const liquidAboveFloor = round2(totals.cash - (Number(rm.cash_floor) || 3224));
    const runwayMonths =
      monthlyBurn > 0 ? round2(totals.cash / monthlyBurn) : 0;
    const ytdLlcNet = Math.max(0, round2(ytdLlcIncome - ytdLlcDeductible));
    const taxRate = Number(rm.tax_rate) || 0.28;
    const estQuarterlyTax = round2((ytdLlcNet * taxRate) / 4);
    const estAnnualTax = round2(ytdLlcNet * taxRate);

    const sfAccountsCount = accounts.filter((a) => a.sync_source === "simplefin").length;
    const sfLastUpdated = accounts
      .filter((a) => a.sync_source === "simplefin")
      .reduce((m, a) => Math.max(m, Number(a.updated) || 0), 0);

    return json({
      today,
      totals,
      accounts,
      snapshots,
      roadmapSettings: rm,
      roadmap,
      alpaca,
      stripe: {
        connected: !!stripeCred,
        lastSynced: stripeSync?.syncedAt || stripeCred?.updated || 0,
        lastSyncResult: stripeSync,
      },
      simplefin: {
        connected: !!sfCred,
        accountCount: sfAccountsCount,
        lastSynced: sfSync?.syncedAt || sfLastUpdated || sfCred?.updated || 0,
        lastSyncResult: sfSync,
      },
      cashflow: {
        m30Income: round2(m30Income),
        m30PersonalSpend: round2(m30PersonalSpend),
        m30LlcSpend: round2(m30LlcSpend),
        monthlyBurn,
        runwayMonths,
        liquidAboveFloor,
        ytdLlcIncome: round2(ytdLlcIncome),
        ytdLlcDeductible: round2(ytdLlcDeductible),
        ytdLlcNet,
        estQuarterlyTax,
        estAnnualTax,
        ytdPersonalSpend: round2(ytdPersonalSpend),
        categorySpend: Object.entries(categorySpend)
          .sort((a, b) => b[1] - a[1])
          .map(([category, amount]) => ({ category, amount })),
      },
      transactions: txRows.slice(0, 1500),
    });
  }

  if (action === "personal-account-save") {
    const accId = str(b.id || "", 64, false) || "acc_" + id().slice(0, 12);
    const name = str(b.name, 80);
    const kind = str(b.kind, 20);
    check(["cash", "investment", "retirement", "debt", "property"].includes(kind), 400);
    const institution = str(b.institution || "", 80, false);
    const balance = round2(Number(b.balance));
    check(Number.isFinite(balance) && balance >= -1e9 && balance <= 1e9, 400);
    const apr = round2(Number(b.apr) || 0);
    const creditLimit = round2(Number(b.credit_limit) || 0);
    const includeCore = b.include_core === false || kind === "property" ? 0 : 1;
    const notes = str(b.notes || "", 500, false);
    const syncSource = b.sync_source === "alpaca" ? "alpaca" : "manual";

    await run(
      c,
      `INSERT INTO fin_accounts (id,name,kind,institution,balance,apr,credit_limit,include_core,sync_source,notes,updated)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET
         name=excluded.name, kind=excluded.kind, institution=excluded.institution,
         balance=excluded.balance, apr=excluded.apr, credit_limit=excluded.credit_limit,
         include_core=excluded.include_core, notes=excluded.notes, updated=excluded.updated`,
      accId,
      name,
      kind,
      institution,
      balance,
      apr,
      creditLimit,
      includeCore,
      syncSource,
      notes,
      c.now,
    );
    const accounts = await all(c, "SELECT * FROM fin_accounts ORDER BY kind, name");
    const totals = await saveTodaySnapshot(c, accounts);
    return json({ ok: true, id: accId, totals });
  }

  if (action === "personal-account-delete") {
    const accId = str(b.id, 64);
    await run(c, "DELETE FROM fin_accounts WHERE id=?", accId);
    const accounts = await all(c, "SELECT * FROM fin_accounts ORDER BY kind, name");
    const totals = await saveTodaySnapshot(c, accounts);
    return json({ ok: true, totals });
  }

  if (action === "personal-roadmap-save") {
    const fields = {
      current_age: Math.max(18, Math.min(80, Number(b.current_age) || 30)),
      target_age: Math.max(25, Math.min(90, Number(b.target_age) || 40)),
      debt_free_date: isValidDay(b.debt_free_date) ? b.debt_free_date : "2028-01-14",
      cash_floor: Math.max(0, round2(b.cash_floor ?? 3224)),
      emergency_target: Math.max(0, round2(b.emergency_target ?? 15000)),
      net_paycheck: Math.max(0, round2(b.net_paycheck ?? 2229)),
      retirement_per_check: Math.max(0, round2(b.retirement_per_check ?? 230.08)),
      debt_check_alloc: Math.max(0, round2(b.debt_check_alloc ?? 1800)),
      post_debt_alloc: Math.max(0, round2(b.post_debt_alloc ?? 1350)),
      off_check_voo: Math.max(0, round2(b.off_check_voo ?? 500)),
      annual_raise: Math.max(0, Math.min(0.25, Number(b.annual_raise) || 0.03)),
      tax_rate: Math.max(0, Math.min(0.55, Number(b.tax_rate) || 0.28)),
      monthly_burn: Math.max(100, round2(b.monthly_burn ?? 2200)),
      return_low: Math.max(0, Math.min(0.2, Number(b.return_low) || 0.05)),
      return_base: Math.max(0, Math.min(0.25, Number(b.return_base) || 0.07)),
      return_high: Math.max(0, Math.min(0.3, Number(b.return_high) || 0.09)),
    };
    await run(
      c,
      `INSERT INTO fin_roadmap (id,current_age,target_age,debt_free_date,cash_floor,emergency_target,net_paycheck,retirement_per_check,debt_check_alloc,post_debt_alloc,off_check_voo,annual_raise,tax_rate,monthly_burn,return_low,return_base,return_high,updated)
       VALUES (1,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET
         current_age=excluded.current_age, target_age=excluded.target_age, debt_free_date=excluded.debt_free_date,
         cash_floor=excluded.cash_floor, emergency_target=excluded.emergency_target, net_paycheck=excluded.net_paycheck,
         retirement_per_check=excluded.retirement_per_check, debt_check_alloc=excluded.debt_check_alloc,
         post_debt_alloc=excluded.post_debt_alloc, off_check_voo=excluded.off_check_voo,
         annual_raise=excluded.annual_raise, tax_rate=excluded.tax_rate, monthly_burn=excluded.monthly_burn,
         return_low=excluded.return_low, return_base=excluded.return_base, return_high=excluded.return_high,
         updated=excluded.updated`,
      fields.current_age,
      fields.target_age,
      fields.debt_free_date,
      fields.cash_floor,
      fields.emergency_target,
      fields.net_paycheck,
      fields.retirement_per_check,
      fields.debt_check_alloc,
      fields.post_debt_alloc,
      fields.off_check_voo,
      fields.annual_raise,
      fields.tax_rate,
      fields.monthly_burn,
      fields.return_low,
      fields.return_base,
      fields.return_high,
      c.now,
    );
    return json({ ok: true });
  }

  if (action === "personal-tx-save") {
    const txId = str(b.id || "", 64, false) || "tx_" + id().slice(0, 12);
    const day = isValidDay(b.day) ? b.day : today;
    const amount = round2(Math.abs(Number(b.amount)));
    check(Number.isFinite(amount) && amount > 0 && amount < 1e8, 400, "Enter a valid amount.");
    const kind = str(b.kind || "expense", 20);
    check(["income", "expense", "transfer", "debt_payment", "investment"].includes(kind), 400);
    const entity = b.entity === "llc" ? "llc" : "personal";
    const category = str(b.category || "General", 60, false) || "General";
    const merchant = str(b.merchant || "", 120, false);
    const account = str(b.account || "", 80, false);
    const deductible = b.deductible || entity === "llc" ? 1 : 0;
    const notes = str(b.notes || "", 500, false);

    await run(
      c,
      `INSERT INTO fin_transactions (id,day,amount,kind,entity,category,merchant,account,deductible,notes,created)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET
         day=excluded.day, amount=excluded.amount, kind=excluded.kind, entity=excluded.entity,
         category=excluded.category, merchant=excluded.merchant, account=excluded.account,
         deductible=excluded.deductible, notes=excluded.notes`,
      txId,
      day,
      amount,
      kind,
      entity,
      category,
      merchant,
      account,
      deductible,
      notes,
      c.now,
    );
    return json({ ok: true, id: txId });
  }

  if (action === "personal-tx-import") {
    const rows = Array.isArray(b.rows) ? b.rows.slice(0, 200) : [];
    check(rows.length > 0, 400, "No valid transactions to import.");
    const batch = [];
    for (const r of rows) {
      const day = isValidDay(r.day) ? r.day : today;
      const amount = round2(Math.abs(Number(r.amount)));
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const kind = ["income", "expense", "transfer", "debt_payment", "investment"].includes(r.kind)
        ? r.kind
        : "expense";
      const entity = r.entity === "llc" ? "llc" : "personal";
      const category = str(String(r.category || "General").slice(0, 60), 60, false) || "General";
      const merchant = str(String(r.merchant || "").slice(0, 120), 120, false);
      const account = str(String(r.account || "").slice(0, 80), 80, false);
      const deductible = r.deductible || entity === "llc" ? 1 : 0;
      const notes = str(String(r.notes || "").slice(0, 500), 500, false);
      batch.push(
        stmt(
          c,
          `INSERT INTO fin_transactions (id,day,amount,kind,entity,category,merchant,account,deductible,notes,created)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          "tx_" + id().slice(0, 12),
          day,
          amount,
          kind,
          entity,
          category,
          merchant,
          account,
          deductible,
          notes,
          c.now,
        ),
      );
    }
    check(batch.length > 0, 400, "No valid transactions found.");
    await c.env.DB.batch(batch);
    return json({ ok: true, imported: batch.length });
  }

  if (action === "personal-tx-delete") {
    const txId = str(b.id, 64);
    await run(c, "DELETE FROM fin_transactions WHERE id=?", txId);
    return json({ ok: true });
  }

  if (action === "personal-habits") {
    const focusDay = isValidDay(b.day) ? b.day : today;
    const start90 = addDays(today, -89);
    const start30 = addDays(today, -29);
    const start7 = addDays(today, -6);

    let habitRows = await all(
      c,
      "SELECT * FROM habits WHERE active=1 ORDER BY sort_order ASC, created ASC",
    );
    // Retire legacy manual-checkbox starter rows & ensure journal-fed core habits exist cleanly
    const legacyIds = new Set(["hab_wake", "hab_write", "hab_read", "hab_nospend", "hab_caffeine", "hab_pages", "hab_deepwork"]);
    const existingIds = new Set(habitRows.map((h) => h.id));
    const seedMissing = [];
    for (const lid of legacyIds) {
      if (existingIds.has(lid)) {
        seedMissing.push(stmt(c, "UPDATE habits SET active=0 WHERE id=?", lid));
      }
    }
    for (let i = 0; i < DEFAULT_JOURNAL_HABITS.length; i++) {
      const dh = DEFAULT_JOURNAL_HABITS[i];
      if (!existingIds.has(dh.id)) {
        seedMissing.push(
          stmt(
            c,
            `INSERT OR IGNORE INTO habits (id,name,kind,unit,target,direction,step,sort_order,active,created)
             VALUES (?,?, 'binary', ?, 1, 'at_least', 1, ?, 1, ?)`,
            dh.id,
            dh.name,
            dh.hint,
            i + 1,
            c.now,
          ),
        );
      }
    }
    if (seedMissing.length) {
      await c.env.DB.batch(seedMissing);
      habitRows = await all(
        c,
        "SELECT * FROM habits WHERE active=1 ORDER BY sort_order ASC, created ASC",
      );
    }

    const [journal90, logs90, tx90, journalCountRow, profileRow] = await Promise.all([
      all(
        c,
        "SELECT id, day, entry_time, body FROM journal_entries WHERE day>=? ORDER BY day DESC, created DESC",
        start90,
      ),
      all(c, "SELECT * FROM habit_logs WHERE day>=? ORDER BY day ASC", start90),
      all(
        c,
        "SELECT day, amount, kind, entity FROM fin_transactions WHERE day>=? AND kind='expense'",
        start90,
      ),
      one(c, "SELECT COUNT(*) AS n, COUNT(DISTINCT day) AS days FROM journal_entries"),
      one(c, "SELECT note FROM daily_notes WHERE day='_profile_5yr'"),
    ]);

    let profile5yr = null;
    if (profileRow?.note) {
      try {
        profile5yr = JSON.parse(profileRow.note);
      } catch {}
    }

    const { enrichedHabits, entriesByDay } = inferJournalHabits(
      habitRows,
      journal90,
      logs90,
      today,
    );

    const journalDaysSet = new Set(entriesByDay.keys());
    const journalStreak = computeStreak(journalDaysSet, today);
    let journalDays30 = 0;
    for (const d of journalDaysSet) {
      if (d >= start30) journalDays30++;
    }

    const spendByDay = new Map();
    for (const tx of tx90) {
      if (tx.entity !== "personal") continue;
      spendByDay.set(
        tx.day,
        round2((spendByDay.get(tx.day) || 0) + Math.abs(Number(tx.amount) || 0)),
      );
    }

    const activeCount = Math.max(1, enrichedHabits.length);
    const heatmap = [];
    let weekDoneTotal = 0,
      weekPossible = 0;
    let highHabitDays = 0,
      highHabitSpend = 0,
      lowHabitDays = 0,
      lowHabitSpend = 0;

    for (let i = 89; i >= 0; i--) {
      const d = addDays(today, -i);
      const matched = [];
      for (const h of enrichedHabits) {
        if (h.doneSet.has(d)) matched.push(h.name);
      }
      const doneCount = matched.length;
      const ratio = doneCount / activeCount;
      const spend = spendByDay.get(d) || 0;
      const dayEntries = entriesByDay.get(d) || [];
      heatmap.push({
        day: d,
        done: doneCount,
        total: enrichedHabits.length,
        ratio: round2(ratio),
        entryCount: dayEntries.length,
        matched,
        spend,
      });
      if (d >= start7) {
        weekDoneTotal += doneCount;
        weekPossible += enrichedHabits.length;
      }
      if (dayEntries.length > 0) {
        if (doneCount >= 2) {
          highHabitDays++;
          highHabitSpend += spend;
        } else {
          lowHabitDays++;
          lowHabitSpend += spend;
        }
      }
    }

    const focusEntries = (entriesByDay.get(focusDay) || []).map((e) => ({
      id: e.id,
      entry_time: e.entry_time,
      body: e.body.slice(0, 240),
    }));
    const weeklyScore = weekPossible > 0 ? Math.round((weekDoneTotal / weekPossible) * 100) : 0;

    return json({
      today,
      focusDay,
      journalStreak,
      journalDays30,
      totalJournalEntries: journalCountRow?.n || 0,
      totalJournalDays: journalCountRow?.days || 0,
      profile5yr,
      habits: enrichedHabits.map(({ doneSet, ...rest }) => ({
        ...rest,
        baseline: profile5yr?.habits?.[rest.id] || null,
      })),
      focusEntries,
      heatmap,
      weeklyScore,
      correlation: {
        highHabitDays,
        highAvgSpend: highHabitDays ? round2(highHabitSpend / highHabitDays) : 0,
        lowHabitDays,
        lowAvgSpend: lowHabitDays ? round2(lowHabitSpend / lowHabitDays) : 0,
      },
    });
  }

  if (action === "personal-habit-log") {
    const habitId = str(b.habit_id, 64);
    const habit = await one(c, "SELECT * FROM habits WHERE id=?", habitId);
    check(habit, 404, "Habit not found.");
    const day = isValidDay(b.day) ? b.day : today;
    const value = Number(b.value);
    check(Number.isFinite(value) && value >= 0 && value <= 100000, 400);
    const done = b.done !== undefined ? (b.done ? 1 : 0) : evaluateHabitDone(habit, value);
    await run(
      c,
      `INSERT INTO habit_logs (habit_id,day,value,done,updated)
       VALUES (?,?,?,?,?)
       ON CONFLICT(habit_id,day) DO UPDATE SET value=excluded.value, done=excluded.done, updated=excluded.updated`,
      habitId,
      day,
      value,
      done,
      c.now,
    );
    return json({ ok: true, habit_id: habitId, day, value, done: !!done });
  }

  if (action === "personal-habit-save") {
    const habitId = str(b.id || "", 64, false) || "hab_" + id().slice(0, 10);
    const name = str(b.name, 60);
    const kind = b.kind === "numeric" ? "numeric" : "binary";
    const rawUnit = str(b.unit || "", 500, false);
    const builtin = DEFAULT_JOURNAL_HABITS.find((d) => d.id === habitId);
    const unit =
      builtin && rawUnit && rawUnit !== builtin.hint
        ? "custom:" + rawUnit.replace(/^custom:/i, "")
        : rawUnit;
    const target = Number(b.target) || 1;
    const direction = ["at_least", "at_most", "track"].includes(b.direction)
      ? b.direction
      : "at_least";
    const step = Math.max(0.1, Number(b.step) || 1);
    const sortOrder = Number.isInteger(b.sort_order) ? b.sort_order : 20;
    await run(
      c,
      `INSERT INTO habits (id,name,kind,unit,target,direction,step,sort_order,active,created)
       VALUES (?,?,?,?,?,?,?,?,1,?)
       ON CONFLICT(id) DO UPDATE SET
         name=excluded.name, kind=excluded.kind, unit=excluded.unit, target=excluded.target,
         direction=excluded.direction, step=excluded.step, sort_order=excluded.sort_order, active=1`,
      habitId,
      name,
      kind,
      unit,
      target,
      direction,
      step,
      sortOrder,
      c.now,
    );
    return json({ ok: true, id: habitId });
  }

  if (action === "personal-habit-delete") {
    const habitId = str(b.id, 64);
    await run(c, "UPDATE habits SET active=0 WHERE id=?", habitId);
    return json({ ok: true });
  }

  if (action === "personal-note-save") {
    const day = isValidDay(b.day) ? b.day : today;
    const note = str(b.note || "", 2000, false);
    const mood = Math.max(0, Math.min(5, Number(b.mood) || 0));
    await run(
      c,
      `INSERT INTO daily_notes (day,note,mood,updated)
       VALUES (?,?,?,?)
       ON CONFLICT(day) DO UPDATE SET note=excluded.note, mood=excluded.mood, updated=excluded.updated`,
      day,
      note,
      mood,
      c.now,
    );
    return json({ ok: true, day });
  }

  if (action === "personal-journal-bridge-save") {
    const webhookUrl = str(b.webhookUrl || "", 400);
    const secret = str(b.secret || "", 128);
    check(isAppsScriptUrl(webhookUrl), 400, "Enter a valid Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec).");
    check(secret.length >= 12, 400, "Secret token must be at least 12 characters.");
    await setSecretVal(c, "journal_doc_bridge", JSON.stringify({ webhookUrl, secret }));
    const synced = await syncJournalDoc(c);
    if (!synced.ok) {
      await run(c, "DELETE FROM personal_secrets WHERE key='journal_doc_bridge'");
      check(false, 400, synced.reason || "Could not reach Google Doc bridge.");
    }
    return json({ ok: true, sync: synced });
  }

  if (action === "personal-journal-bridge-disconnect") {
    await run(c, "DELETE FROM personal_secrets WHERE key='journal_doc_bridge'");
    return json({ ok: true });
  }

  if (action === "personal-journal-sync") {
    const synced = await syncJournalDoc(c);
    return json({ ok: !!synced.ok, sync: synced });
  }

  if (action === "personal-journal-list") {
    const q = str(b.q || "", 100, false);
    const limit = Math.min(200, Math.max(10, Number(b.limit) || 80));
    const bridge = await getJournalBridge(c);
    let entries;
    if (q) {
      const like = "%" + q + "%";
      entries = await all(
        c,
        "SELECT * FROM journal_entries WHERE body LIKE ? OR day LIKE ? ORDER BY day DESC, created ASC LIMIT ?",
        like,
        like,
        limit,
      );
    } else {
      entries = await all(
        c,
        "SELECT * FROM journal_entries ORDER BY day DESC, created ASC LIMIT ?",
        limit,
      );
    }
    const countRow = await one(
      c,
      "SELECT COUNT(*) AS n, COUNT(DISTINCT day) AS days FROM journal_entries",
    );
    return json({
      entries,
      totalEntries: countRow?.n || 0,
      totalDays: countRow?.days || 0,
      docConnected: !!bridge,
      docLastUpdated: bridge?.updated || 0,
      docUrl:
        "https://docs.google.com/document/d/16P9-Xe1VC1QFTTzkiM-ASy4DHt4PQAffgelW01hztJA/edit",
    });
  }

  if (action === "personal-journal-add") {
    const day = isValidDay(b.day) ? b.day : today;
    const body = str(b.body, 8000);
    const entryTime =
      str(b.entry_time || "", 20, false) ||
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Chicago",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
        .format(new Date(c.now))
        .toLowerCase();
    const entryId = "jrn_" + id().slice(0, 12);
    const docId = "16P9-Xe1VC1QFTTzkiM-ASy4DHt4PQAffgelW01hztJA";
    const bridge = await getJournalBridge(c);

    // Write to D1 immediately so the UI responds in <100ms.
    // Mark 'Admin · Syncing' while the background bridge push is in flight so a concurrent
    // Sync Doc click or cron tick never appends a duplicate.
    const initialSource = bridge ? "Admin · Syncing" : "Admin · Quick Entry";
    await run(
      c,
      `INSERT INTO journal_entries (id,day,entry_time,body,source,doc_id,created)
       VALUES (?,?,?,?,?,?,?)`,
      entryId,
      day,
      entryTime,
      body,
      initialSource,
      docId,
      c.now,
    );

    // Push to Google Apps Script in the background; if it fails, reset to Quick Entry so Sync Doc/cron retries once
    let docSynced = false;
    let docError = "";
    if (bridge) {
      const pushTask = (async () => {
        try {
          await callJournalBridge(bridge, { action: "append", day, entry_time: entryTime, body });
          await run(c, "UPDATE journal_entries SET source='Journal #6 - 30 Years Old' WHERE id=?", entryId);
          docSynced = true;
        } catch (err) {
          docError = err?.message || "Doc push failed; saved locally.";
          await run(c, "UPDATE journal_entries SET source='Admin · Quick Entry' WHERE id=?", entryId).catch(() => {});
        }
      })();
      if (c.ctx?.waitUntil) {
        c.ctx.waitUntil(pushTask);
        docSynced = true;
      } else {
        await pushTask;
      }
    }

    const entry = {
      id: entryId,
      day,
      entry_time: entryTime,
      body,
      source: docSynced ? "Journal #6 - 30 Years Old" : "Admin · Quick Entry",
      doc_id: docId,
      created: c.now,
    };
    return json({ ok: true, id: entryId, day, entry_time: entryTime, entry, docSynced, docError });
  }

  if (action === "personal-journal-update") {
    const entryId = str(b.id, 64);
    const existing = await one(c, "SELECT * FROM journal_entries WHERE id=?", entryId);
    check(existing, 404, "Entry not found.");
    const day = isValidDay(b.day) ? b.day : existing.day;
    const entryTime = str(b.entry_time ?? existing.entry_time ?? "", 20, false);
    const body = str(b.body, 8000);
    await run(
      c,
      "UPDATE journal_entries SET day=?, entry_time=?, body=? WHERE id=?",
      day,
      entryTime,
      body,
      entryId,
    );
    let docSynced = false;
    let docError = "";
    const bridge = await getJournalBridge(c);
    if (bridge && existing.doc_id === "16P9-Xe1VC1QFTTzkiM-ASy4DHt4PQAffgelW01hztJA") {
      const pushTask = (async () => {
        try {
          await callJournalBridge(bridge, {
            action: "update",
            day: existing.day,
            old_time: existing.entry_time || "",
            old_body: existing.body || "",
            entry_time: entryTime,
            body,
          });
          docSynced = true;
        } catch (err) {
          docError = err?.message || "";
        }
      })();
      if (c.ctx?.waitUntil) {
        c.ctx.waitUntil(pushTask);
        docSynced = true;
      } else {
        await pushTask;
      }
    }
    return json({ ok: true, id: entryId, day, entry_time: entryTime, body, docSynced, docError });
  }

  if (action === "personal-journal-delete") {
    const entryId = str(b.id, 64);
    const existing = await one(c, "SELECT * FROM journal_entries WHERE id=?", entryId);
    await run(c, "DELETE FROM journal_entries WHERE id=?", entryId);
    let docSynced = false;
    const bridge = await getJournalBridge(c);
    if (bridge && existing && existing.doc_id === "16P9-Xe1VC1QFTTzkiM-ASy4DHt4PQAffgelW01hztJA") {
      const pushTask = (async () => {
        try {
          await callJournalBridge(bridge, {
            action: "delete",
            day: existing.day,
            entry_time: existing.entry_time || "",
            body: existing.body || "",
          });
          docSynced = true;
        } catch {}
      })();
      if (c.ctx?.waitUntil) {
        c.ctx.waitUntil(pushTask);
        docSynced = true;
      } else {
        await pushTask;
      }
    }
    return json({ ok: true, docSynced });
  }

  check(false, 404);
}
