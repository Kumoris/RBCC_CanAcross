#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
mkdir -p public/audio
voice_pair() {
 say -v Tingting -r 175 -o "public/audio/$1-zh.wav" --file-format=WAVE --data-format=LEI16 "$2"
 say -v Samantha -r 165 -o "public/audio/$1-en.wav" --file-format=WAVE --data-format=LEI16 "$3"
}
voice_pair oil '我们用花生油，酱汁里还有一点芝麻油。' 'We use peanut oil and a little sesame oil in the sauce.'
voice_pair dish '这是鲜虾肠粉，每份十五元，主要用鲜虾和米浆，淋上酱油。' 'This is our shrimp rice roll. One serving costs fifteen yuan. We use fresh shrimp, rice batter, and soy sauce.'
voice_pair menu '鲜虾肠粉十五元，叉烧包十二元，姜汁豆花十元，还有虾饺皇。' 'Shrimp rice rolls, fifteen yuan. Barbecue pork buns, twelve. Ginger tofu pudding, ten. And shrimp dumplings.'
voice_pair store '我们是榕记点心，在广州荔湾区，卖早茶、点心和肠粉。每天早上七点开门，晚上九点关门，人均四十元。' 'We are Rong Ji Dim Sum, in Liwan, Guangzhou. We serve morning tea, dim sum and rice rolls from seven A M to nine P M. The average spend is forty yuan.'
ls -l public/audio
