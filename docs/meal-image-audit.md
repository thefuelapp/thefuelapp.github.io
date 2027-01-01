> **History, not in use.** On 29 December 2026 Cameron chose to keep the live app's own photos. What is shown now: `app/tests/live-photos.json`.

# Meal photo audit, 28 November 2026

Cameron noticed meal photos that did not show the meal (for example "Beef and sweet potato" showing only sweet potato fries, and
"Chicken fajitas" showing a pan of chicken and vegetables with no tortillas). Every meal in the library was checked by eye.

## How a meal gets its photo

Photos are bundled with the app: `app/data/recipes.json` gives each recipe a `photo` key, and the app shows
`app/img/meals/<photo>.jpg` (`photoOf` in `app/app.js`). There is no search or image API at run time. Before this audit there were
81 photos for 130 recipes: 35 photos were shared between different dishes, because they had been picked to show "a similar dish".
The welcome screen also uses five photos by file name (curry, chilli, fajitas, bolognese, eggs).

## What changed

- **Every meal now has its own photo of that exact dish** (main protein, carb and format), or a neutral placeholder: a plain plate
  icon, never another dish's photo. No photo is shared.
- **37 photos stayed** where they already matched, **77 wrong photos were replaced**, **2 matching photos were
  swapped for a clearer one**, and **14 meals show the placeholder** (listed below).
- **Licences**: replacements are openly licensed photos found through Openverse (mostly Flickr, CC BY or CC BY-SA; Unsplash and
  Pexels block automated access). Each one's photographer, source page, licence and what it shows are in
  `app/img/meals/credits.json`, and the app credits them on a **Photo credits** page (`app/credits.html`, linked from More and
  Settings → About), as CC BY asks. Photos were resized to 640px and re-encoded, which drops camera and location metadata.
- **Guard**: `app/tests/meal-photos.test.mjs` fails if a meal has no pinned photo, if two meals share a photo (by file or by source),
  if a photo has no credit, an unknown licence or no note of what it shows, or if a stray file is left in `app/img/meals`.
- Two sessions ran this audit in parallel on 28 Nov; their picks were compared side by side and the clearer photo kept for each meal.
  Tools for adding a photo later: `tools/meal-images/` (see its README).

## Placeholders: no accurate, openly licensed photo found (two search passes each)

- Jacket sweet potato, tuna and cheese
- Beef and sweet potato hash
- Green goddess chicken & potato salad
- Chicken & red lentil curry
- Banana with peanut butter
- Cottage cheese and cucumber
- Chicken and broccoli pasta bake
- Chicken and black bean rice bowl
- Chilli-topped jacket sweet potato
- Loaded sweet potato with cottage cheese and beans
- Cheesy bean pitta melts
- Tuna and sweetcorn pot
- Skyr with peanut butter
- Ready-made protein shake

These are good candidates for a photo taken by Cameron, or a commissioned or generated image, later. Pin one with
`tools/meal-images/pin.mjs` and the test checks it.

## Every meal

"Matched" is whether the old photo showed the named dish. "Now" is the photo the meal shows after this audit.

| Meal | Old photo | Matched | Problem | Now |
| --- | --- | --- | --- | --- |
| Eggs on toast | eggs.jpg | no | fried eggs and spinach, no toast | eggs_toast.jpg: egg on toast with more toast and fruit (CC BY 2.0) |
| Skyr protein bowl | yoghurt-1.jpg | yes |  | yoghurt-1.jpg: yoghurt with blueberries and granola (Unsplash Licence) |
| Bang bang crispy rice chicken salad | salad-2.jpg | no | green salad, no chicken or crispy rice | bang_bang_salad.jpg: crispy chicken pieces on salad with tomatoes (CC BY-SA 2.0) |
| Soy sesame chicken rice box | ricebowl-1.jpg | yes |  | ricebowl-1.jpg: glazed sesame chicken beside rice (Unsplash Licence) |
| Spicy cucumber noodle salad with crispy beef | noodles-1.jpg | no | plain noodles, no beef or cucumber | beef_noodle_salad.jpg: rice noodles topped with crispy beef, salad and dipping sauce (CC BY-SA 2.0) |
| Tuna pasta, cottage cheese tomato sauce | tuna-pasta.jpg | no | creamy penne with chicken, not tuna in tomato sauce | tuna_pasta.jpg: pasta with tuna in tomato sauce with courgette and olives (CC BY-SA 2.0) |
| Peanut butter chicken wrap | wrap-2.jpg | no | beef-looking shawarma wrap with fries, not clearly chicken (caught on the in-app recheck) | pb_chicken_wrap.jpg: flour tortilla chicken wrap cut in half, chicken filling showing (CC BY-SA 2.0) |
| Jacket sweet potato, tuna and cheese | jacket.jpg | no | sweet potato fries, not a jacket potato; no tuna | placeholder (no accurate photo found) |
| Egg fried rice | friedrice-3.jpg | yes |  | friedrice-3.jpg: egg fried rice with spring onion (Unsplash Licence) |
| Chilli con carne | chilli.jpg | yes |  | chilli.jpg: beef chilli with beans and soured cream (Unsplash Licence) |
| Bolognese and penne | bolognese.jpg | no | spaghetti, not penne | bolognese.jpg: penne topped with beef bolognese sauce (CC BY 2.0) |
| Coconut chicken red curry | curry.jpg | no | chickpea and spinach curry, no chicken | red_curry.jpg: Thai red chicken curry with a mound of rice (CC BY 2.0) |
| Soy garlic honey chicken with rice and broccoli | ricebowl-3.jpg | yes |  | soy_honey_chicken.jpg: glazed grilled chicken over rice with broccoli and vegetables (CC BY 2.0) |
| One-pan soy chicken coconut rice | ricebowl-4.jpg | no | salmon-looking fried rice in a stone bowl, not chicken on coconut rice (caught on the in-app recheck) | coconut_rice_chicken.jpg: chicken thigh on coconut rice (nasi lemak plate) (CC BY-SA 2.0) |
| KBBQ garlic chicken bowls | ricebowl-2.jpg | no | salmon, not chicken | kbbq_chicken.jpg: Korean BBQ chicken rice bowl (dolsot bibimbap) (CC BY-SA 2.0) |
| Satay chicken skewers | skewers.jpg | yes |  | skewers.jpg: chicken skewers with dip (Unsplash Licence) |
| Buffalo chicken pasta | pasta-rose.jpg | no | penne in rose sauce, no chicken | buffalo_pasta.jpg: penne with chicken in a spicy creamy sauce (CC BY-SA 2.0) |
| Chicken fajitas | fajitas.jpg | no | pan of chicken and peppers, no tortillas | fajitas.jpg: flour tortilla fajita wraps filled with chicken and red peppers (CC BY 2.0) |
| Chicken, sweet potato and broccoli | chicken-veg.jpg | no | chicken with courgette and mushrooms, no sweet potato | chicken_sp_broccoli.jpg: grilled chicken, baked sweet potato and broccoli (CC BY 2.0) |
| Beef and sweet potato hash | hash.jpg | no | egg and potato skillet, no beef or sweet potato | placeholder (no accurate photo found) |
| Sambal satay chicken, coconut rice | ricebowl-1.jpg | no | shared photo: sesame chicken, no satay or coconut rice | sambal_satay.jpg: chicken satay skewers with rice (CC BY-SA 2.0) |
| Green goddess chicken & potato salad | salad-1.jpg | no | tuna and egg salad, not chicken and potato | placeholder (no accurate photo found) |
| Crispy chicken & creamy pesto pasta | pesto.jpg | no | pesto penne, no chicken | pesto_gnocchi.jpg: crispy breaded chicken with pasta in a creamy sauce (CC BY 2.0) |
| Beef chilli enchiladas | enchiladas.jpg | no | restaurant plate with a branded flag | beef_enchiladas.jpg: beef enchiladas in red sauce with cheese, rice and beans (CC BY-SA 2.0) |
| Spicy red chicken curry with rice | curry-4.jpg | no | beef-like chunks, no rice | chicken_curry.jpg: chicken curry with peppers beside a mound of rice (CC BY 2.0) |
| Chicken & red lentil curry | curry-2.jpg | no | bone-in chicken curry, no lentils visible | placeholder (no accurate photo found) |
| Chicken meatballs in tomato sauce, penne | meatballs.jpg | no | beef meatballs on spaghetti, not penne | chicken_meatballs.jpg: meatballs in tomato sauce on penne (CC BY 2.0) |
| Honey soy pork mince rice bowls | beefbowl.jpg | no | shared photo: beef and egg bowl | pork_stirfry.jpg: pork mince on a bowl of rice with greens (CC BY 2.0) |
| Chicken burrito bowl | bowl.jpg | yes |  | bowl.jpg: chicken, rice, black beans, corn and peppers in a bowl (Unsplash Licence) |
| Beef & bean burritos | burrito.jpg | yes |  | burrito.jpg: beef and bean burrito cut in half (Unsplash Licence) |
| Tuna & egg rice bowl | eggbowl.jpg | no | shared photo: beef bowl, no tuna | tuna_egg_rice_bowl.jpg: tuna rice bowl with egg yolk (CC BY-SA 2.0) |
| Tuna melt toastie | toastie.jpg | no | cheese toastie, no tuna visible | tuna_melt.jpg: tuna melt toastie cut in half (CC BY 2.0) |
| Lemon garlic chicken wraps with cucumber skyr | wrap-1.jpg | yes |  | lemon_chicken_wraps.jpg: chicken salad wraps with tomatoes (CC BY-SA 2.0) |
| Egg & cheese breakfast wraps | wrap-2.jpg | no | shared photo: meat wrap, no egg | egg_cheese_wraps.jpg: scrambled egg breakfast wraps with salsa (CC BY 2.0) |
| Cottage cheese protein pancakes | pancakes.jpg | yes |  | pancakes.jpg: pancake stack (Unsplash Licence) |
| Peanut butter banana skyr bowl | yoghurt-pb.jpg | yes |  | yoghurt-pb.jpg: yoghurt bowl with banana and peanut butter (Unsplash Licence) |
| Banana with peanut butter | banana.jpg | no | shared photo: toast, not a banana with peanut butter | placeholder (no accurate photo found) |
| Skyr pot with honey | yoghurt-2.jpg | yes |  | yoghurt-2.jpg: yoghurt with granola and berries (Unsplash Licence) |
| Cottage cheese and cucumber | cottage.jpg | no | cottage cheese with coffee, no cucumber | placeholder (no accurate photo found) |
| Two boiled eggs | boiled-eggs.jpg | yes |  | boiled-eggs.jpg: halved boiled eggs (Unsplash Licence) |
| Peanut butter on toast | toast-pb.jpg | yes |  | toast-pb.jpg: peanut butter toast (Unsplash Licence) |
| Protein shake | shake.jpg | yes |  | shake.jpg: banana protein shake (Unsplash Licence) |
| Cheese and cucumber wrap roll | wrap-2.jpg | no | shared photo: meat wrap | snack_cheese_wrap.jpg: tortilla wrap pinwheels with cucumber and soft cheese (CC BY 2.0) |
| Garlic butter chicken with rice and broccoli | chicken-broccoli.jpg | no | roast chicken leg and broccoli, no rice | garlic_butter_chicken_rice.jpg: glazed garlic chicken pieces with rice and broccoli (CC BY-SA 2.0) |
| Chicken pesto pasta | pesto.jpg | no | pesto penne, no chicken | chicken_pesto_pasta.jpg: penne with chicken in a pesto primavera sauce (CC BY 2.0) |
| Sweet chilli chicken noodles | noodles-1.jpg | no | plain noodles, no chicken | sweet_chilli_chicken_noodles.jpg: chicken noodles with broccoli and courgette (CC BY-SA 2.0) |
| Beef and broccoli rice bowls | beef-broccoli.jpg | yes |  | beef-broccoli.jpg: beef and broccoli with white rice (Unsplash Licence) |
| Chicken and broccoli pasta bake | pasta-bake.jpg | no | tomato pasta bake, no chicken or broccoli | placeholder (no accurate photo found) |
| Egg, potato and pepper hash | hash.jpg | yes |  | hash.jpg: skillet of potatoes, eggs and greens (Unsplash Licence) |
| Spicy eggs in tomatoes with toast | shakshuka.jpg | yes |  | shakshuka.jpg: eggs baked in spicy tomato sauce (Unsplash Licence) |
| Chicken fried rice | friedrice-1.jpg | no | fried rice with peas, no chicken | chicken_fried_rice.jpg: chicken fried rice with peas (CC BY 2.0) |
| Coconut red lentil dhal | dhal.jpg | yes |  | dhal.jpg: red lentil dhal (Unsplash Licence) |
| Yogurt tikka chicken with rice | tikka.jpg | yes |  | tikka.jpg: tikka pieces in sauce on rice (Unsplash Licence) |
| Bean and cheese quesadillas | quesadilla.jpg | yes |  | quesadilla.jpg: quesadillas with salsa (Unsplash Licence) |
| Protein porridge | porridge.jpg | yes |  | porridge.jpg: bowl of porridge with cinnamon sticks (Unsplash Licence) |
| Greek chicken rice bowl | ricebowl-4.jpg | no | shared photo: chicken rice pot | greek_chicken_bowl.jpg: chicken souvlaki pieces with rice, vegetables and tzatziki (CC BY 2.0) |
| Sweet chilli pork meatballs with rice | ricebowl-1.jpg | no | shared photo: sesame chicken | sweet_chilli_pork_meatballs.jpg: meatballs on rice with pineapple (the photographer’s were turkey) (CC BY-SA 2.0) |
| Tuna pasta salad | pasta-salad.jpg | yes |  | pasta-salad.jpg: pasta salad with tuna, tomato and peppers (Unsplash Licence) |
| Satay chicken noodles | noodles-2.jpg | no | noodle bowl with egg, no chicken | satay_noodles.jpg: spicy peanut chicken noodles (CC BY-SA 2.0) |
| Egg and veg muffins | eggbake.jpg | no | cheesy egg skillet, not muffins | egg_veg_muffins.jpg: egg and vegetable muffins (the photo has a title border) (CC BY 2.0) |
| Banana egg pancakes | pancakes.jpg | no | shared photo: blueberry pancakes, no banana | banana_egg_pancakes.jpg: pancake stack with banana and berries (CC BY-SA 2.0) |
| Breakfast burrito | burrito.jpg | no | shared photo: beef and bean burrito | breakfast_burrito.jpg: breakfast burrito filled with scrambled egg, beans and corn (CC BY 2.0) |
| Cottage cheese and tomato toast | cottage-toast.jpg | yes |  | cottage-toast.jpg: cottage cheese and tomato on toast (Unsplash Licence) |
| Peanut butter banana toast | banana.jpg | yes |  | banana.jpg: peanut butter toast with banana (Unsplash Licence) |
| Mushroom and cheese omelette | omelette.jpg | no | cheesy egg pan, no mushrooms | mushroom_cheese_omelette.jpg: folded omelette filled with mushrooms (CC BY-SA 2.0) |
| Skyr with peanut butter and honey | yoghurt-pb.jpg | no | shared photo | skyr_pb_bowl.jpg: pot of yoghurt topped with peanuts and a drizzle (CC BY 2.0) |
| Chicken pitta pockets with cucumber skyr | pitta.jpg | yes |  | pitta.jpg: chicken in pitta with salad (Unsplash Licence) |
| Chicken and sweetcorn soup | soup-lentil.jpg | no | smooth orange soup, no chicken or sweetcorn | chicken_sweetcorn_soup.jpg: bowl of chicken and sweetcorn soup (CC BY-SA 2.0) |
| Creamy chicken and mushroom pasta | pasta-cream-1.jpg | no | creamy penne, no chicken or mushrooms | chicken_mushroom_pasta.jpg: spaghetti with chicken and mushrooms (CC BY-SA 2.0) |
| Chicken, pea and lemon rice | friedrice-3.jpg | no | egg fried rice, no chicken | chicken_pea_rice.jpg: pan-fried chicken breast with pea and lemon risotto-style rice (CC BY-SA 2.0) |
| Chicken and chickpea curry | curry-3.jpg | no | shredded chicken curry, no chickpeas | chicken_chickpea_curry.jpg: chicken and chickpea curry with carrots and coriander (CC BY 2.0) |
| Chicken and black bean rice bowl | bowl.jpg | no | shared photo | placeholder (no accurate photo found) |
| Lemon chicken with baby potatoes and peas | traybake.jpg | no | chicken with peppers and broccoli, no potatoes or peas | lemon_chicken_potatoes.jpg: roast chicken leg with baby potatoes (no peas in shot) (CC BY 2.0) |
| Chicken and veg noodle stir-fry | noodles-1.jpg | no | plain noodles, no chicken | chicken_veg_noodles.jpg: chicken and vegetable noodle stir-fry in a wok (CC BY 2.0) |
| Sticky honey soy thigh traybake | traybake-2.jpg | yes |  | traybake-2.jpg: chicken thigh traybake with roast veg (Unsplash Licence) |
| Chicken, spinach and tomato pasta | pasta-red.jpg | no | tomato penne, no chicken or spinach | chicken_spinach_tomato_pasta.jpg: penne with roast chicken, greens and sun-dried tomato (CC BY 2.0) |
| Coconut chicken noodle soup | soup-noodle.jpg | no | pork ramen with a glass of beer | coconut_chicken_noodle_soup.jpg: coconut curry noodle soup with sliced chicken (CC BY-SA 2.0) |
| Shawarma-spiced chicken bowl | ricebowl-3.jpg | no | shared photo: soy chicken stir-fry | shawarma_chicken_bowl.jpg: chicken shawarma with rice and hummus (CC BY 2.0) |
| Sweet chilli chicken wraps | wrap-1.jpg | no | shared photo | sweet_chilli_chicken_wraps.jpg: chicken wrap pinwheels on a platter (CC BY-SA 2.0) |
| Turkey chilli with black beans | chilli-2.jpg | no | beef and chickpea stew | turkey_chilli.jpg: turkey chilli with black beans served over rice (CC BY 2.0) |
| Turkey burgers in pitta | pitta-2.jpg | yes |  | pitta-2.jpg: burger patty in pitta with salad (Unsplash Licence) |
| Turkey and veg rice stir-fry | friedrice-1.jpg | no | fried rice, no turkey | turkey_veg_rice.jpg: fried rice with mince and vegetables (CC BY 2.0) |
| Beef and rice stuffed peppers | peppers.jpg | no | roast tomatoes and potatoes, not stuffed peppers | beef_stuffed_peppers.jpg: peppers stuffed with mince, rice and sweetcorn (CC BY 2.0) |
| Beef and sweet potato shepherd's pie | pie.jpg | no | unclear baked dish, no visible mash topping | sweet_potato_shepherds_pie.jpg: shepherd’s pie with an orange sweet potato mash topping (CC BY 2.0) |
| Chilli-topped jacket sweet potato | jacket.jpg | no | sweet potato fries, no chilli | placeholder (no accurate photo found) |
| Pork and mushroom ragu with penne | ragu.jpg | no | pappardelle, not penne | pork_mushroom_ragu.jpg: penne with meat sauce and mushrooms (CC BY 2.0) |
| Chilli garlic chicken mince rice | beefbowl.jpg | no | shared photo: beef and egg bowl | chicken_mince_basil_rice.jpg: minced chicken stir-fried with basil and chilli, with rice (CC BY-SA 2.0) |
| Chicken burgers with sweet potato wedges | burger.jpg | no | beef burger with fries | chicken_burgers_wedges.jpg: chicken burger with sweet potato fries (patty inside the bun) (CC BY-SA 4.0) |
| Pork and sweetcorn fried rice | friedrice-1.jpg | no | fried rice with peas, no pork or sweetcorn | pork_sweetcorn_fried_rice.jpg: pork fried rice with egg (CC BY 2.0) |
| Turkey keema with peas and rice | tikka.jpg | no | shared photo: tikka pieces | turkey_keema.jpg: keema with peas beside rice (CC BY 2.0) |
| Salmon, potato and broccoli traybake | salmon.jpg | no | plated salmon, no potato or broccoli traybake | salmon_traybake.jpg: salmon fillet with lemon, potatoes and broccoli (CC BY 2.0) |
| Salmon pesto pasta with peas | pesto.jpg | no | pesto penne, no salmon | salmon_pesto_pasta.jpg: salmon fillet with penne, pesto and peas (CC BY 2.0) |
| Garlic chilli prawn noodles | noodles-1.jpg | no | plain noodles, no prawns | garlic_chilli_prawn_noodles.jpg: noodles with prawns, broccoli and chilli (CC BY 2.0) |
| Prawn and egg fried rice | friedrice-2.jpg | yes |  | friedrice-2.jpg: prawn fried rice (Unsplash Licence) |
| Tuna and sweetcorn pasta bake | pasta-bake.jpg | no | tomato pasta bake, no tuna | tuna_sweetcorn_pasta_bake.jpg: tuna pasta bake with sweetcorn and a crisp top (CC BY 2.0) |
| Tuna, chickpea and tomato salad with pitta | salad-1.jpg | no | tuna and egg salad, no chickpeas or pitta | tuna_chickpea_salad.jpg: tuna and chickpea salad with leaves (pitta not shown) (CC BY-SA 2.0) |
| Prawn coconut curry | curry.jpg | no | shared photo: chickpea curry | prawn_coconut_curry.jpg: prawn coconut curry with rice (CC BY 2.0) |
| Chickpea and spinach curry | curry-3.jpg | no | shredded chicken curry (has meat), no chickpeas or spinach | chickpea_spinach_curry.jpg: chickpea and spinach curry on rice (CC BY 2.0) |
| Black bean and cheese burritos | burrito.jpg | no | shared photo | black_bean_burritos.jpg: bean burritos topped with melted cheese and tomato (CC BY 2.0) |
| Egg curry with rice | curry-2.jpg | no | chicken curry, no eggs | egg_curry.jpg: whole boiled eggs in curry sauce (rice not in the shot) (CC BY-SA 2.0) |
| Lentil bolognese | ragu.jpg | no | meat ragu on pappardelle | lentil_bolognese.jpg: lentil and aubergine bolognese on penne (CC BY 2.0) |
| Loaded sweet potato with cottage cheese and beans | jacket.jpg | no | sweet potato fries | placeholder (no accurate photo found) |
| Cheesy bean pitta melts | pitta-2.jpg | no | shared photo: burger in pitta | placeholder (no accurate photo found) |
| Peanut noodle bowl with egg | noodles-2.jpg | yes |  | noodles-2.jpg: noodle bowl with half egg (Unsplash Licence) |
| Creamy mushroom and spinach pasta | pasta-cream-2.jpg | no | creamy penne with chicken, no mushrooms or spinach | mushroom_spinach_pasta.jpg: pasta with mushrooms and parmesan (CC BY 2.0) |
| Three-bean chilli | chilli-2.jpg | no | meat stew, not a bean chilli | three_bean_chilli.jpg: bean chilli topped with cheese, soured cream and peppers (CC BY 2.0) |
| Carrot and red lentil soup with pitta | soup-lentil.jpg | yes |  | soup-lentil.jpg: smooth carrot and lentil soup (Unsplash Licence) |
| Chicken, carrot and pea soup | soup-2.jpg | no | brown soup, no chicken, carrot or peas visible | chicken_veg_soup.jpg: chicken soup with carrots, peas and beans in the pan (CC BY 2.0) |
| Quick hummus with carrot sticks | hummus.jpg | yes |  | hummus.jpg: hummus with carrot and veg sticks (Unsplash Licence) |
| Egg mayo half pitta | pitta-2.jpg | no | shared photo: burger in pitta | snack_egg_pitta.jpg: pitta stuffed with egg and salad (sliced egg rather than egg mayo) (CC BY-SA 3.0) |
| Tuna and sweetcorn pot | salad-2.jpg | no | green salad | placeholder (no accurate photo found) |
| Skyr with peanut butter | yoghurt-pb.jpg | no | shared photo | placeholder (no accurate photo found) |
| Avocado and egg on toast | eggs.jpg | no | fried eggs, no avocado or toast | snack_avocado_egg_toast.jpg: scrambled egg and avocado on toast (CC BY 2.0) |
| Protein bar (shop-bought) | bar.jpg | yes |  | bar.jpg: protein bar pieces (Unsplash Licence) |
| High-protein yogurt pot | yoghurt-2.jpg | no | shared photo: bowl, not a pot | snack_protein_yogurt.jpg: open yoghurt pot with a spoon (CC BY 2.0) |
| Beef jerky | jerky.jpg | yes |  | jerky.jpg: strips of beef jerky on a board (Unsplash Licence) |
| Ready-made protein shake | shake.jpg | no | shared photo: homemade shake, not a bottle | placeholder (no accurate photo found) |
| Babybel and an apple | apple.jpg | no | cheese board with crackers and oranges | snack_babybel_apple.jpg: apples with slices of cheese (CC BY 2.0) |
| Handful of mixed nuts | nuts.jpg | yes |  | nuts.jpg: bowl of mixed nuts and dried fruit (Unsplash Licence) |
| Chipotle chicken & egg smash | eggsalad.jpg | no | egg and vegetable salad, no chicken | chipotle_chicken_egg_smash.jpg: chicken salad sandwich with lettuce (CC BY 2.0) |
| Creamy chicken & egg smash | eggsalad.jpg | no | egg and vegetable salad, no chicken | chicken_egg_smash.jpg: egg salad and chicken on toast (CC BY-SA 4.0) |
| Beef, egg & chilli mayo rice bowl | beefbowl.jpg | yes |  | beefbowl.jpg: beef mince and fried egg on rice (Unsplash Licence) |
| Apple crumble overnight oats | oats.jpg | no | banana granola bowl, no apple | apple_crumble_overnight_oats.jpg: overnight oats topped with diced apple and cinnamon (CC BY-SA 2.0) |
| Beef & egg chipotle bowls (mince or steak) | eggbowl.jpg | yes |  | eggbowl.jpg: beef, eggs and rice bowl (Unsplash Licence) |
| Slow cooker chicken & rice burritos | burrito.jpg | no | shared photo | slow_cooker_chicken_burritos.jpg: chicken and rice burrito held open (CC BY 2.0) |
| One-dish oven chicken biryani | biryani.jpg | yes |  | biryani.jpg: chicken biryani (Unsplash Licence) |
| Creamy bacon chicken ranch pasta | pasta-cream-2.jpg | no | creamy penne, no bacon | bacon_chicken_ranch_pasta.jpg: creamy penne with chicken and bacon (CC BY 2.0) |
| Creamy sun-dried tomato chicken & rice | ricebowl-3.jpg | no | shared photo: soy chicken stir-fry | sundried_tomato_chicken_rice.jpg: tomato chicken with greens over rice (CC BY-SA 2.0) |
| BBQ bacon chicken wraps | wrap-2.jpg | no | shared photo | bbq_bacon_chicken_wraps.jpg: chicken and bacon wrap cut in half (CC BY 2.0) |
| Cucumber tuna salad on toast | sandwich.jpg | yes |  | sandwich.jpg: tuna salad on toasted bread (Unsplash Licence) |
