# Meal photos

Every meal shows its own photo of that exact dish, pinned in `app/data/recipes.json` (`photo`) and credited in
`app/img/meals/credits.json`. Audit of 28 Nov 2026 and the rules: `docs/meal-image-audit.md`. `app/tests/meal-photos.test.mjs`
keeps it that way.

To give a meal a photo (or a better one):

```sh
swiftc -O -o shots-out/meal-audit/contact-sheet tools/meal-images/contact-sheet.swift   # once
swiftc -O -o shots-out/meal-audit/resize tools/meal-images/resize.swift                 # once
# 1. candidates: openly licensed photos from Openverse, with a contact sheet per meal to look at
echo '{"loaded_sweet_potato": ["stuffed sweet potato beans", "loaded baked sweet potato"]}' > shots-out/meal-audit/q.json
node tools/meal-images/find-candidates.mjs shots-out/meal-audit/q.json shots-out/meal-audit/cand
# 2. look at shots-out/meal-audit/cand/<id>.jpg; only pick a photo that shows the exact dish (protein, carb, format)
echo '{"loaded_sweet_potato": {"n": 3, "shows": "baked sweet potato topped with beans and cottage cheese"}}' > shots-out/meal-audit/picks.json
# 3. pin it: downloads, resizes to 640px, strips metadata, sets the recipe's photo, writes the credit
node tools/meal-images/pin.mjs shots-out/meal-audit/picks.json shots-out/meal-audit/cand
npm test
```

A photo you took yourself works too: save it as `app/img/meals/<recipe id>.jpg` (640px wide), set that recipe's `photo` to the
recipe id, and add a `credits.json` entry (licence `CC0` if you are giving it away, or your own name and a licence you choose).
