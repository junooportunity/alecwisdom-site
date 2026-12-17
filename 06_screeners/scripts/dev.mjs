import { local, admin } from "./local.mjs";
const site = await local(Number(process.env.PORT || 8787), { seed: true });
console.log(
  "Individual invitation",
  site.url,
  "\nAdmin",
  site.origin + "/admin/screeners",
  admin,
);
for (const sig of ["SIGINT", "SIGTERM"])
  process.on(sig, async () => {
    await site.mf.dispose();
    process.exit();
  });
