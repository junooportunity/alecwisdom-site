#!/bin/sh
set -eu
mkdir -p .local
# Timed alignment reel. No private footage. Generate once, stream-copy repeats.
ffmpeg -v error -y -f lavfi -i "testsrc2=size=1146x480:rate=24:duration=10" -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=10" -vf "eq=saturation=0.18:brightness=-0.13" -af "volume=0.15,afade=out:st=0.3:d=0.4" -c:v libx264 -preset ultrafast -threads 2 -crf 32 -pix_fmt yuv420p -c:a aac .local/loop.mp4
ffmpeg -v error -y -stream_loop 50 -i .local/loop.mp4 -t 510 -c copy -movflags +faststart .local/sample.mp4
