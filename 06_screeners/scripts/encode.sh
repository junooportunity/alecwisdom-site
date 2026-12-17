#!/bin/sh
# Input must be a scope Rec.709 video-range master with a finished stereo mix.
set -eu
test "$#" = 2 || { echo "Usage: sh scripts/encode.sh input.mov output.mp4"; exit 1; }
ffmpeg -n -i "$1" -map 0:v:0 -map 0:a:0 -map_metadata -1 -map_chapters -1 \
 -vf 'scale=1920:804:flags=lanczos+accurate_rnd:in_range=tv:out_range=tv,setsar=1,format=yuv420p' \
 -c:v libx264 -preset medium -crf 16 -maxrate 16M -bufsize 32M -g 48 -profile:v high -level:v 4.1 \
 -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
 -c:a aac -ar 48000 -b:a 320k -write_tmcd 0 -movflags +faststart "$2"
