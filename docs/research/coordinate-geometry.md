# Learning coordinate geometry through games

Research basis for chapter C (coordinate geometry, Grade 9: distance, midpoint, gradient, parallel and
perpendicular lines, equations of a line, investigations; plus rearranging formulas). Compiled December 2026
from several literature searches. Numbers marked ✔ were checked in the original paper; all others are as
reported by the search summaries and should be read as "reported", not "verified".

The research base for these exact topics at age 12–15 is thin and mostly descriptive. No controlled study tests
drawing the triangle vs the distance formula, or turning the slope triangle for perpendicular gradients. The
design below is informed inference from nearby evidence.

## 1. Common errors by topic

| Topic | Documented errors | Source (reported) |
|---|---|---|
| Distance | forgetting the square root; mixing x and y; giving a point instead of a length | Setiawan 2022, 81 university students |
| Surds | cannot find the square factor (√68 = √(4·17)); factorises right, writes it wrong (√18 → 2√3) | Baybayon & Lapinid 2024, Grade 9, 30/46; Walz 1998 |
| Midpoint | confusing midpoint, distance and gradient formulas; reusing a part result | South African NSC diagnostic report 2023 |
| Midpoint backwards | computes another midpoint instead of working back; fix taught as B = 2M − A or "equal steps" | same |
| Gradient | rise/run flipped; subtraction order mixed; vertical line called gradient 0 | Birgin 2012, 115 Grade 8: 57.4% fully right on x = −2 |
| Perpendicular | reciprocal without sign change; sign change without reciprocal | Cho & Nagle 2017 (32 and 29 cases); Anggraini 2018 |
| Equation of a line | m and c swapped; sign of c; c = 0 missed | Ceuppens 2018, 385 age 14–15: 64% formula→graph, 61% graph→formula |
| General form | coefficient of x taken as the gradient without isolating y | Birgin 2012: 59% found the gradient of 2y − 3x = 0 |
| Triangles | "a right triangle cannot be isosceles"; using Pythagoras where its converse is needed | Casanova 2021, 30 Grade 9 |
| Quadrilaterals | square defined as "all sides equal" | Kaur 2020, 240 Grade 8–9: 25–38% |
| Rearranging formulas | letters harder than numbers; target in the denominator hardest; root taken too early; ± lost | Susac 2014, 331 age 13–17 |

Observed in our own learner's work as well (kept anonymous here): isosceles therefore right-angled; stopping one
step early (setting up the equation, then not solving it); rearranging 3x + y = 7 to y = 3x + 7; writing line L's
own coefficients for the perpendicular line.

## 2. How pictures make knowledge stick — rules for every game

| # | Rule | Evidence |
|---|---|---|
| V1 | **The learner builds it; the game does not show it.** A rule constructed alone sticks; a guided rule is found more often but forgotten | ✔ Olsson & Granberg 2019, 129 students age 15–16, perpendicular rule in GeoGebra: guided 68% vs unguided 33% found it in practice, but 60% of guided successes had forgotten it a week later; unguided students who remembered scored higher (5.27 vs 3.60) |
| V2 | **Predict, then see, then explain.** Commit to a guess before every reveal | Karakoc 2025, 82 Grade 10/11, POE d ≈ 1.4 (quasi-experiment) |
| V3 | **Motion beats still pictures; dragging adds nothing over a good animation.** Short, replayable, before and after both visible | ✔ Rolfes, Roth & Schnotz 2020, 152 Grade 8–9: static 6.12 vs animated 7.20 vs interactive 7.34 (adjusted); static vs dynamic β = .18, p = .006; animated vs interactive n.s. Höffler & Leutner 2007: d = 0.37 (26 studies) |
| V4 | **Numbers sit on the picture**, not beside it | ✔ Tindall-Ford et al. 2015, 48 Year 7 (12–13), geometry: integrated 20.3 vs split 14.3 of 26, d = 0.97 |
| V5 | **Translate both ways** (graph → equation, equation → graph); don't just watch linked views update | Roschelle et al. 2007, SimCalc, 825 Grade 8: 0.79 overall, 1.27 complex items, 0.20 simple. Pihlap 2025, 212 Grade 7: no overall gain from GeoGebra |
| V6 | **Fade the picture**: colour + labels → labels → plain, like a test. Always end on plain rounds | Fyfe et al. 2014 concreteness fading (d = 0.76, younger); learning with colour and testing without can hurt (Skulmowski); Reisslein 2006, 74 age 14.6: colour-trained still better on an uncoloured test (η² = .07) |
| V7 | **No decoration** while thinking | Seductive details: retention d ≈ −0.30, transfer −0.48 (39 studies) |
| V8 | **"Where do you see it?"** One short self-explanation at key moments | Aleven & Koedinger 2002 (small, marginal); prompts help selectively |
| V9 | **Mix question types** once each is learned | Rohrer, Dedrick & Burgess 2014, 140 Grade 7: two weeks later 71% vs 21% (gradient), 82% vs 44% (graphing) |
| V10 | **Find the mistake**: tap the wrong step in a worked solution | Booth et al. 2013, 64 Grade 8: conceptual 72% vs 53% (η² = .15) |

Colour must never be the only carrier of meaning (WCAG 1.4.1): every coloured element also carries a label.

## 3. Pictures per topic

| Topic | Picture | Evidence | Gap |
|---|---|---|---|
| Gradient, distance, perpendicular | **The step triangle**: x-step arrow, y-step arrow, words on the arrows. Gradient = y-step over x-step; distance = Pythagoras on the same triangle; perpendicular = the same triangle turned a quarter | Pang 2008 variation, slope: 40–44% vs 11–14%; Birgin 2021, 52 Grade 8, GeoGebra slope, better after 7 weeks | No study of the quarter-turn itself |
| Perpendicular | Learner turns the triangle; predicts the new steps first. Vertical ⟂ horizontal is a separate case (0 and undefined cannot be multiplied) | Olsson & Granberg 2019 (V1) | — |
| Surds | A square of area 68 cut into 4 squares of area 17 → side 2√17 | Prosser & Bismarck 2023, 25 HS, CRA lesson, d = 1.38 within-class (no control) | Not tested on distances |
| Triangle type / right angle | Squares on the three sides; equal sides get tick marks; the right angle sits opposite the biggest square | Pratama 2025, 64 Grade 8, GeoGebra Pythagoras: d = 0.56 (quasi) | No study of locating the right angle from coordinates. Equilateral triangles cannot have all three corners on whole-number grid points |
| Midpoint, equal steps | x-track and y-track separately; the same arrow repeated (A → M → B, or 4 equal steps) | Number-line fractions g = 1.09 (Grade 6, indirect) | No study of step arrows in coordinates |
| Unknown coordinate | Step triangle with "?" on one arrow; predict up or down first | — | No data on "set up but not solved" |
| m and c | Two sliders: c slides the line, m turns it; predict slide or turn first | Ceuppens 2018 (errors) | No rate for "first number is m" |
| General form | Each step applied to every term at once ({−2x both sides}); the graph stays still while the equation changes shape | Birgin 2012 | — |
| Intercepts | Cover-up: the covered term greys out, the point lights up on the axis | Hattikudur 2012, Grade 8: 71% intercept vs 82% slope | No trial of cover-up vs other methods |
| Writing a line | Draggable point on the line; compare "find c" with point-gradient only once one method is secure | Rittle-Johnson & Star 2009: d = 0.36; comparison hurt novices (d = −0.45) | Not tested on lines |
| Context | Tank animation linked to graph and equation: −8 = litres per minute, 480 = start | Brenner 1997, 128 Grade 7–8: conceptual 0.78 | — |
| Rearranging formulas | Do/undo chain: forward operations on x, undone in reverse; when x appears twice → collect and factor; expression tree as a removable aid | Kirshner & Awtry 2004, Grade 7: tree 55.8% vs 40.4%; Umanah 2020 flowchart d = 0.19 (weak) | No visual study on literal equations |
| Moving a term across = | Write "+5 on both sides" in full first; the shortcut is its abbreviation | Ngu & Phan 2022, 75 Grade 8: 68% vs 53% on negative-x equations; Ngu 2023 the other way in one country — no clear winner | — |
| Balance scale | **Not used**: it cannot show negatives or subtracting a negative | Otten 2019 review, 34 articles: mixed; Vlassis 2002 | — |

## 4. What this means for the build
- One picture per idea, the same in every game (the step triangle first).
- Every round: predict → see → explain. Every level: a plain stage at the end; mastery counts only there.
- Every game: a Find the mistake round and a Mixed level; Daily Mix plays the plain stage.
- Exact maths only (fractions, surds in k√r form, undefined as its own state), questions built backwards from the
  answer, and a checker that computes every answer two independent ways.
- Never ES modules (they don't load from `file://`).
