> **History, not in use.** On 29 December 2026 Cameron chose to keep the live app's own photos. What is shown now: `app/tests/live-photos.json`.

# Meal photo restyle (28 Nov 2026)

Cameron wants every meal photo to match the clean studio look of the five studio photos swapped in on 28 Nov (red curry, fajitas,
chicken & rice burritos, bacon chicken ranch pasta, peanut butter chicken wrap) and the bolognese.

**Studio style spec** (used word for word in every prompt): a professional studio food photograph; the exact dish named, with its main protein, carb and format clearly visible; plated in a dark ceramic bowl, plate or slate board; soft diffused studio lighting; shallow depth of field; 45-degree angle; clean neutral dark slate background; appetising, high-end recipe-app look; no text or props that distract.

Every meal in `app/data/recipes.json` was checked by eye against that spec and its name, using its pinned photo (`photo` key,
`app/img/meals/<photo>.jpg`). **KEEP** = already studio quality and accurate. **REDO** = amateur, flat or grainy, not the studio
look (bright or white backgrounds, wooden tables, busy props, hands), inaccurate, or no photo yet (placeholder).

**16 KEEP, 114 REDO** (100 with a photo that falls short, 14 on the placeholder), 130 meals in all.

Prompts for every REDO meal: `tools/meal-images/restyle-prompts.json` (`id`, `name`, `filename`, `prompt`). Generated images go in
`tools/meal-images/generated-restyle/<filename>`. Then: resize to 640px wide JPEG, re-pin the photo keys, credit them in
`app/img/meals/credits.json` as AI-generated for Fuel, keep `npm test` green, check in the iPhone 17 simulator. REDO photos stay
in place until their replacement is in.

Not covered: `curry.jpg` and `eggs.jpg` are used only by the welcome screen photo arc, not pinned to a meal (the arc also uses
`chilli`, `fajitas` and `bolognese`, which are KEEP). Restyle those two too if the welcome screen should match.

| Recipe id | Recipe name | Current file | Verdict | Reason |
|---|---|---|---|---|
| eggs_toast | Eggs on toast | eggs_toast.jpg | REDO | Diner plate with fruit cup and muffin: cluttered, amateur |
| skyr_bowl | Skyr protein bowl | yoghurt-1.jpg | REDO | Bright white background, not the dark studio look |
| bang_bang_salad | Bang bang crispy rice chicken salad | bang_bang_salad.jpg | REDO | Plastic takeaway tub on white: amateur |
| soy_chicken_box | Soy sesame chicken rice box | ricebowl-1.jpg | REDO | Overhead on wood, bright and busy, not studio |
| beef_noodle_salad | Spicy cucumber noodle salad with crispy beef | beef_noodle_salad.jpg | REDO | Restaurant snapshot, side dish of soup in the way |
| tuna_pasta | Tuna pasta, cottage cheese tomato sauce | tuna_pasta.jpg | REDO | Grainy, bright yellow background, unclear dish |
| pb_chicken_wrap | Peanut butter chicken wrap | pb_chicken_wrap.jpg | KEEP | New studio photo (28 Nov), dark slate, exact dish |
| jacket_sp_tuna | Jacket sweet potato, tuna and cheese | (placeholder) | REDO | No photo yet (placeholder) |
| egg_fried_rice | Egg fried rice | friedrice-3.jpg | KEEP | Dark bowl on dark background, clean and professional; egg fried rice with peas and spring onion |
| chilli | Chilli con carne | chilli.jpg | KEEP | Dark bowl on dark background, clean studio shot of chilli con carne |
| bolognese | Bolognese and penne | bolognese.jpg | KEEP | Cameron's named reference for the look; kept as asked (it is a white plate, so check it against the new set) |
| red_curry | Coconut chicken red curry | red_curry.jpg | KEEP | New studio photo (28 Nov), dark bowl, exact dish |
| soy_honey_chicken | Soy garlic honey chicken with rice and broccoli | soy_honey_chicken.jpg | REDO | Bright white background, not the dark studio look |
| coconut_rice_chicken | One-pan soy chicken coconut rice | coconut_rice_chicken.jpg | REDO | Restaurant snapshot of a different dish (nasi lemak with egg) |
| kbbq_chicken | KBBQ garlic chicken bowls | kbbq_chicken.jpg | REDO | Inaccurate: shows bibimbap, not KBBQ chicken |
| satay_chicken | Satay chicken skewers | skewers.jpg | REDO | Busy props and patterned cloth, not studio |
| buffalo_pasta | Buffalo chicken pasta | buffalo_pasta.jpg | REDO | Dim restaurant snapshot, sauce not visible |
| fajitas | Chicken fajitas | fajitas.jpg | KEEP | New studio photo (28 Nov), slate board, exact dish |
| chicken_sp_broccoli | Chicken, sweet potato and broccoli | chicken_sp_broccoli.jpg | REDO | Amateur snapshot with a white border |
| beef_sweet_potato | Beef and sweet potato hash | (placeholder) | REDO | No photo yet (placeholder) |
| sambal_satay | Sambal satay chicken, coconut rice | sambal_satay.jpg | REDO | Restaurant snapshot, busy plate |
| green_goddess | Green goddess chicken & potato salad | (placeholder) | REDO | No photo yet (placeholder) |
| pesto_gnocchi | Crispy chicken & creamy pesto pasta | pesto_gnocchi.jpg | REDO | Inaccurate: spaghetti alfredo, not crispy chicken and pesto penne |
| beef_enchiladas | Beef chilli enchiladas | beef_enchiladas.jpg | REDO | Dim restaurant snapshot, busy plate |
| chicken_curry | Spicy red chicken curry with rice | chicken_curry.jpg | REDO | Inaccurate: a yellow stir-fry, not a red curry |
| chicken_lentil_curry | Chicken & red lentil curry | (placeholder) | REDO | No photo yet (placeholder) |
| chicken_meatballs | Chicken meatballs in tomato sauce, penne | chicken_meatballs.jpg | REDO | Busy restaurant plate with garlic bread |
| pork_stirfry | Honey soy pork mince rice bowls | pork_stirfry.jpg | REDO | Amateur overhead snapshot, unclear dish |
| burrito_bowl | Chicken burrito bowl | bowl.jpg | REDO | Light grey background, styled but not the dark studio look |
| beef_bean_burrito | Beef & bean burritos | burrito.jpg | REDO | Rustic wooden board and bright props, not studio |
| tuna_egg_rice_bowl | Tuna & egg rice bowl | tuna_egg_rice_bowl.jpg | REDO | Inaccurate: looks like a poke bowl with tofu |
| tuna_melt | Tuna melt toastie | tuna_melt.jpg | KEEP | Studio-lit on black, tuna melt toastie clearly shown |
| lemon_chicken_wraps | Lemon garlic chicken wraps with cucumber skyr | lemon_chicken_wraps.jpg | REDO | Blue cloth and loose fruit, amateur |
| egg_cheese_wraps | Egg & cheese breakfast wraps | egg_cheese_wraps.jpg | REDO | Bright snapshot with ketchup and onion, amateur |
| protein_pancakes | Cottage cheese protein pancakes | pancakes.jpg | REDO | Rustic wooden table and props, not studio |
| pb_banana_skyr | Peanut butter banana skyr bowl | yoghurt-pb.jpg | REDO | Coconut-shell bowl, busy, not studio |
| snack_banana_pb | Banana with peanut butter | (placeholder) | REDO | No photo yet (placeholder) |
| snack_skyr_pot | Skyr pot with honey | yoghurt-2.jpg | REDO | Bright polka-dot bowl and props, not studio |
| snack_cottage_cucumber | Cottage cheese and cucumber | (placeholder) | REDO | No photo yet (placeholder) |
| snack_boiled_eggs | Two boiled eggs | boiled-eggs.jpg | KEEP | Dark, professional shot of halved boiled eggs |
| snack_pb_toast | Peanut butter on toast | toast-pb.jpg | REDO | Odd staged shot on a wire rack with scattered nuts |
| snack_shake | Protein shake | shake.jpg | REDO | Hand in shot, not studio |
| snack_cheese_wrap | Cheese and cucumber wrap roll | snack_cheese_wrap.jpg | REDO | Blurry close-up, unclear dish |
| garlic_butter_chicken_rice | Garlic butter chicken with rice and broccoli | garlic_butter_chicken_rice.jpg | REDO | Amateur snapshot on a patterned plate |
| chicken_pesto_pasta | Chicken pesto pasta | chicken_pesto_pasta.jpg | REDO | Amateur snapshot, white plate |
| sweet_chilli_chicken_noodles | Sweet chilli chicken noodles | sweet_chilli_chicken_noodles.jpg | REDO | Amateur snapshot, white plate |
| beef_broccoli_rice | Beef and broccoli rice bowls | beef-broccoli.jpg | REDO | Light background, portrait crop, not studio |
| chicken_broccoli_bake | Chicken and broccoli pasta bake | (placeholder) | REDO | No photo yet (placeholder) |
| egg_potato_hash | Egg, potato and pepper hash | hash.jpg | KEEP | Dark slate, cast-iron pan, professional; eggs, potato and peppers visible |
| spicy_eggs_tomatoes | Spicy eggs in tomatoes with toast | shakshuka.jpg | REDO | Busy pan shot, no toast |
| chicken_fried_rice | Chicken fried rice | chicken_fried_rice.jpg | REDO | Amateur snapshot |
| coconut_lentil_dhal | Coconut red lentil dhal | dhal.jpg | KEEP | Dark background, clean professional shot of red lentil dhal |
| tikka_chicken_rice | Yogurt tikka chicken with rice | tikka.jpg | REDO | Inaccurate: a curry, not charred tikka chicken |
| bean_cheese_quesadilla | Bean and cheese quesadillas | quesadilla.jpg | KEEP | Dark, moody professional shot of quesadillas |
| protein_porridge | Protein porridge | porridge.jpg | REDO | Looks like rice pudding, cinnamon-stick props |
| greek_chicken_bowl | Greek chicken rice bowl | greek_chicken_bowl.jpg | REDO | Amateur restaurant snapshot, inaccurate |
| sweet_chilli_pork_meatballs | Sweet chilli pork meatballs with rice | sweet_chilli_pork_meatballs.jpg | REDO | Amateur snapshot on a patterned plate |
| tuna_pasta_salad | Tuna pasta salad | pasta-salad.jpg | REDO | Bright white background, not the dark studio look |
| satay_noodles | Satay chicken noodles | satay_noodles.jpg | REDO | Grainy, dark and unclear |
| egg_veg_muffins | Egg and veg muffins | egg_veg_muffins.jpg | REDO | Cartoon background with text: not usable |
| banana_egg_pancakes | Banana egg pancakes | banana_egg_pancakes.jpg | REDO | Amateur snapshot |
| breakfast_burrito | Breakfast burrito | breakfast_burrito.jpg | REDO | Amateur snapshot, white plate |
| cottage_tomato_toast | Cottage cheese and tomato toast | cottage-toast.jpg | REDO | Pale blue plate on wood, not studio |
| pb_banana_toast | Peanut butter banana toast | banana.jpg | REDO | Staged, odd props, not studio |
| mushroom_cheese_omelette | Mushroom and cheese omelette | mushroom_cheese_omelette.jpg | REDO | Amateur snapshot, white plate |
| skyr_pb_bowl | Skyr with peanut butter and honey | skyr_pb_bowl.jpg | REDO | Plastic tub on wood, amateur |
| chicken_pitta_pockets | Chicken pitta pockets with cucumber skyr | pitta.jpg | REDO | Light background, busy, not studio |
| chicken_sweetcorn_soup | Chicken and sweetcorn soup | chicken_sweetcorn_soup.jpg | REDO | Amateur snapshot |
| chicken_mushroom_pasta | Creamy chicken and mushroom pasta | chicken_mushroom_pasta.jpg | REDO | Amateur snapshot, inaccurate pasta |
| chicken_pea_rice | Chicken, pea and lemon rice | chicken_pea_rice.jpg | REDO | Amateur snapshot on a blue plate |
| chicken_chickpea_curry | Chicken and chickpea curry | chicken_chickpea_curry.jpg | REDO | Amateur snapshot, portrait crop |
| chicken_black_bean_bowl | Chicken and black bean rice bowl | (placeholder) | REDO | No photo yet (placeholder) |
| lemon_chicken_potatoes | Lemon chicken with baby potatoes and peas | lemon_chicken_potatoes.jpg | REDO | Amateur snapshot, white plate |
| chicken_veg_noodles | Chicken and veg noodle stir-fry | chicken_veg_noodles.jpg | REDO | Amateur pan snapshot |
| sticky_thigh_traybake | Sticky honey soy thigh traybake | traybake-2.jpg | REDO | Inaccurate (whole chicken with red onions), busy props |
| chicken_spinach_tomato_pasta | Chicken, spinach and tomato pasta | chicken_spinach_tomato_pasta.jpg | REDO | Amateur snapshot, white plate |
| coconut_chicken_noodle_soup | Coconut chicken noodle soup | coconut_chicken_noodle_soup.jpg | REDO | Amateur snapshot |
| shawarma_chicken_bowl | Shawarma-spiced chicken bowl | shawarma_chicken_bowl.jpg | REDO | Amateur snapshot, unclear dish |
| sweet_chilli_chicken_wraps | Sweet chilli chicken wraps | sweet_chilli_chicken_wraps.jpg | REDO | Amateur snapshot on white |
| turkey_chilli | Turkey chilli with black beans | turkey_chilli.jpg | REDO | Amateur snapshot, white plate |
| turkey_burger_pitta | Turkey burgers in pitta | pitta-2.jpg | REDO | Amateur snapshot |
| turkey_veg_rice | Turkey and veg rice stir-fry | turkey_veg_rice.jpg | REDO | Amateur snapshot |
| beef_stuffed_peppers | Beef and rice stuffed peppers | beef_stuffed_peppers.jpg | REDO | Amateur snapshot |
| sweet_potato_shepherds_pie | Beef and sweet potato shepherd's pie | sweet_potato_shepherds_pie.jpg | REDO | Amateur snapshot, busy table |
| chilli_jacket_sweet_potato | Chilli-topped jacket sweet potato | (placeholder) | REDO | No photo yet (placeholder) |
| pork_mushroom_ragu | Pork and mushroom ragu with penne | pork_mushroom_ragu.jpg | REDO | Restaurant snapshot, busy plate |
| chicken_mince_basil_rice | Chilli garlic chicken mince rice | chicken_mince_basil_rice.jpg | REDO | Restaurant snapshot |
| chicken_burgers_wedges | Chicken burgers with sweet potato wedges | chicken_burgers_wedges.jpg | REDO | Amateur snapshot on a tray |
| pork_sweetcorn_fried_rice | Pork and sweetcorn fried rice | pork_sweetcorn_fried_rice.jpg | REDO | Amateur snapshot |
| turkey_keema | Turkey keema with peas and rice | turkey_keema.jpg | REDO | Amateur snapshot on a canteen tray |
| salmon_traybake | Salmon, potato and broccoli traybake | salmon_traybake.jpg | REDO | Amateur snapshot, wrong sides |
| salmon_pesto_pasta | Salmon pesto pasta with peas | salmon_pesto_pasta.jpg | REDO | Amateur close-up, wrong vegetables |
| garlic_chilli_prawn_noodles | Garlic chilli prawn noodles | garlic_chilli_prawn_noodles.jpg | REDO | Amateur snapshot, white plate |
| prawn_egg_fried_rice | Prawn and egg fried rice | friedrice-2.jpg | REDO | Props (tray, chopsticks, spoons) distract |
| tuna_sweetcorn_pasta_bake | Tuna and sweetcorn pasta bake | tuna_sweetcorn_pasta_bake.jpg | REDO | Amateur snapshot |
| tuna_chickpea_salad | Tuna, chickpea and tomato salad with pitta | tuna_chickpea_salad.jpg | REDO | Amateur snapshot, unclear dish |
| prawn_coconut_curry | Prawn coconut curry | prawn_coconut_curry.jpg | REDO | Amateur snapshot |
| chickpea_spinach_curry | Chickpea and spinach curry | chickpea_spinach_curry.jpg | REDO | Grainy close-up |
| black_bean_burritos | Black bean and cheese burritos | black_bean_burritos.jpg | REDO | Amateur snapshot on a blue plate |
| egg_curry | Egg curry with rice | egg_curry.jpg | REDO | Amateur snapshot |
| lentil_bolognese | Lentil bolognese | lentil_bolognese.jpg | REDO | Amateur snapshot, pine nuts not in recipe |
| loaded_sweet_potato | Loaded sweet potato with cottage cheese and beans | (placeholder) | REDO | No photo yet (placeholder) |
| cheesy_bean_pitta | Cheesy bean pitta melts | (placeholder) | REDO | No photo yet (placeholder) |
| peanut_noodle_bowl | Peanut noodle bowl with egg | noodles-2.jpg | REDO | Inaccurate: instant ramen, no peanut sauce |
| mushroom_spinach_pasta | Creamy mushroom and spinach pasta | mushroom_spinach_pasta.jpg | REDO | Amateur snapshot, wrong pasta |
| three_bean_chilli | Three-bean chilli | three_bean_chilli.jpg | REDO | Amateur snapshot, laptop and mouse in shot |
| carrot_lentil_soup | Carrot and red lentil soup with pitta | soup-lentil.jpg | REDO | No pitta, white bowl |
| chicken_veg_soup | Chicken, carrot and pea soup | chicken_veg_soup.jpg | REDO | Amateur pan snapshot |
| snack_hummus_carrots | Quick hummus with carrot sticks | hummus.jpg | REDO | Busy wooden board |
| snack_egg_pitta | Egg mayo half pitta | snack_egg_pitta.jpg | REDO | Amateur snapshot, blue background |
| snack_tuna_sweetcorn | Tuna and sweetcorn pot | (placeholder) | REDO | No photo yet (placeholder) |
| snack_skyr_pb | Skyr with peanut butter | (placeholder) | REDO | No photo yet (placeholder) |
| snack_avocado_egg_toast | Avocado and egg on toast | snack_avocado_egg_toast.jpg | REDO | Amateur snapshot, busy background |
| snack_protein_bar | Protein bar (shop-bought) | bar.jpg | REDO | Odd staged shot, portrait crop |
| snack_protein_yogurt | High-protein yogurt pot | snack_protein_yogurt.jpg | REDO | Overhead plastic pot with spoon, amateur |
| snack_beef_jerky | Beef jerky | jerky.jpg | REDO | Wooden board, rustic props |
| snack_rtd_shake | Ready-made protein shake | (placeholder) | REDO | No photo yet (placeholder) |
| snack_babybel_apple | Babybel and an apple | snack_babybel_apple.jpg | REDO | Bright, white background, wrong cheese |
| snack_nuts | Handful of mixed nuts | nuts.jpg | KEEP | Dark background, clean professional bowl of mixed nuts |
| chipotle_chicken_egg_smash | Chipotle chicken & egg smash | chipotle_chicken_egg_smash.jpg | REDO | Bright orange background, unclear dish |
| chicken_egg_smash | Creamy chicken & egg smash | chicken_egg_smash.jpg | REDO | Light background, portrait crop, not studio |
| beef_egg_rice_bowl | Beef, egg & chilli mayo rice bowl | beefbowl.jpg | REDO | Hand in shot, amateur |
| apple_crumble_overnight_oats | Apple crumble overnight oats | apple_crumble_overnight_oats.jpg | REDO | Plastic tubs, amateur |
| steak_egg_yumyum_bowl | Beef & egg chipotle bowls (mince or steak) | eggbowl.jpg | REDO | Busy props, unclear dish |
| slow_cooker_chicken_burritos | Slow cooker chicken & rice burritos | slow_cooker_chicken_burritos.jpg | KEEP | New studio photo (28 Nov), dark plate, exact dish |
| oven_chicken_biryani | One-dish oven chicken biryani | biryani.jpg | KEEP | Dark slate background, professional bowl of chicken biryani |
| bacon_chicken_ranch_pasta | Creamy bacon chicken ranch pasta | bacon_chicken_ranch_pasta.jpg | KEEP | New studio photo (28 Nov), dark bowl, exact dish |
| sundried_tomato_chicken_rice | Creamy sun-dried tomato chicken & rice | sundried_tomato_chicken_rice.jpg | REDO | Amateur snapshot, patterned plate |
| bbq_bacon_chicken_wraps | BBQ bacon chicken wraps | bbq_bacon_chicken_wraps.jpg | REDO | Checked paper and pickles, amateur |
| cucumber_tuna_salad | Cucumber tuna salad on toast | sandwich.jpg | KEEP | Dark studio shot of a toasted sandwich with filling and leaves |

## Status: installed (28 Nov 2026)

All 114 REDO images are in `app/img/meals/<slug>.jpg` (640x480), pinned by slug photo keys in `recipes.json`, credited as
AI-generated for Fuel (CC0) in `credits.json`. The 100 old photos they replace were removed (the test allows no unused photos).
Still a little off: black bean and cheese burritos (some chicken visible), high-protein yogurt pot (a bowl with toppings, not a
plain pot), turkey chilli (turkey looks like chunks, not mince), sticky thigh traybake (in a bowl, not a tray), and a few close formats
(pitta vs wrap, bowl vs tray, a loose shepherd's pie, turkey and veg rice with chicken-like pieces).
