# Credits: assets/extra

Sources and licences for supplementary compound images (manifest.json).

## PubChem (NCBI/NLM) structure depictions

Fetched from the PubChem PUG REST API (PNG, 400x400), cropped and padded locally.
NLM/NCBI policy treats most PubChem content as public domain; attribute PubChem as the source. Verify before redistribution if your policy differs.

| key | en | CID | file |
|---|---|---|---|
| adrenalina | epinephrine | 5816 | adrenalina.png |
| agua | water | 962 | agua.png |
| aicar | AICAR (acadesine) | 17513 | aicar.png |
| air | 5-aminoimidazole ribonucleotide | 161500 | air.png |
| alcohol | ethanol | 702 | alcohol.png |
| arginina libre | L-arginine | 6322 | arginina-libre.png |
| bicarbonato | bicarbonate | 769 | bicarbonato.png |
| bilirrubina conjugada | bilirubin diglucuronide | 5280817 | bilirrubina-conjugada.png |
| biotina | biotin | 171548 | biotina.png |
| biotina carboxilada | N1'-carboxybiotin | 165526 | biotina-carboxilada.png |
| biotina libre | biotin | 171548 | biotina-libre.png |
| cair | CAIR (carboxyaminoimidazole ribonucleotide) | 165388 | cair.png |
| co | carbon monoxide | 281 | co.png |
| desoxirribosa-1-fosfato | 2-deoxy-D-ribose 1-phosphate | 439287 | desoxirribosa-1-fosfato.png |
| dtdp | thymidine diphosphate | 164628 | dtdp.png |
| dudp | deoxyuridine diphosphate | 145729 | dudp.png |
| dutp | deoxyuridine triphosphate | 65070 | dutp.png |
| faicar | FAICAR | 166760 | faicar.png |
| fgam | FGAM (N-formylglycinamidine ribonucleotide) | 131878633 | fgam.png |
| fgar | 5'-phosphoribosyl-N-formylglycinamide | 130805 | fgar.png |
| formaldehido | formaldehyde | 712 | formaldehido.png |
| formil-coa | formyl-CoA | 3082032 | formil-coa.png |
| gar | glycinamide ribonucleotide | 160913 | gar.png |
| glucocolico | glycocholic acid | 10140 | glucocolico.png |
| glucoquenodesoxicolico | glycochenodeoxycholic acid | 12544 | glucoquenodesoxicolico.png |
| hmb | β-hydroxy-β-methylbutyrate (HMB) | 69362 | hmb.png |
| inositol trifosfato | inositol 1,4,5-trisphosphate | 439456 | inositol-trifosfato.png |
| litocolico | lithocholic acid | 9903 | litocolico.png |
| n-carbamoil-β-alanina | N-carbamoyl-β-alanine | 111 | n-carbamoil-alanina.png |
| n-carbamoil-β-aminoisobutirato | N-carbamoyl-β-aminoisobutyrate | 160663 | n-carbamoil-aminoisobutirato.png |
| nad+ regenerado | NAD+ | 5892 | nad-regenerado.png |
| nitrogeno atmosferico | nitrogen (N2) | 947 | nitrogeno-atmosferico.png |
| omp | orotidine 5-monophosphate | 160617 | omp.png |
| pgd2 | prostaglandin D2 | 448457 | pgd2.png |
| pge2 | prostaglandin E2 | 5280360 | pge2.png |
| pgf2 | prostaglandin F2α | 5280363 | pgf2.png |
| pgh₂ | prostaglandin H2 | 445049 | pgh.png |
| pgi2 | prostacyclin | 5282411 | pgi2.png |
| pgj2 | prostaglandin J2 | 5280884 | pgj2.png |
| pi | phosphate | 1061 | pi.png |
| pip2 | phosphatidylinositol 4,5-bisphosphate | 5311358 | pip2.png |
| pra | phosphoribosylamine | 3082052 | pra.png |
| saicar | SAICAR | 160666 | saicar.png |
| samp | adenylosuccinate | 447145 | samp.png |
| taurocolico | taurocholic acid | 6675 | taurocolico.png |
| tauroquenodesoxicolico | taurochenodeoxycholic acid | 387316 | tauroquenodesoxicolico.png |
| tromboxano a₂ | thromboxane A2 | 5280497 | tromboxano-a.png |
| txa₂ | thromboxane A2 | 5280497 | txa.png |
| urobilinogeno | urobilinogen | 26818 | urobilinogeno.png |
| xmp | xanthosine 5-monophosphate | 73323 | xmp.png |

## PubChem: assets/mol additions (<cid>.png, listed in quimica.json)

Same source and treatment as above (PubChem PUG REST, `image_size=large`, cropped, 10 px white margin, longest side at most 305 px). Each CID was matched by name and its PubChem molecular formula checked before use.

| CID | PubChem title | formula | quimica.json key |
|---|---|---|---|
| 94715 | D-Glucuronic Acid | C6H10O7 | acido glucuronico |
| 6132 | Cytidine Diphosphate | C9H15N3O11P2 | cdp |
| 188966 | dADP | C10H15N5O9P2 | dadp |
| 135398595 | 2'-Deoxyguanosine-5'-Diphosphate | C10H15N5O10P2 | dgdp |
| 150855 | dCDP | C9H15N3O10P2 | dcdp |
| 166596686 | Cyanocobalamin | C63H88CoN14O14P | vitamina b12 |
| 5281915 | Coenzyme Q10 (depiction of ubiquinone) | C59H90O4 | ubiquinona |
| 135450591 | 10-Formyltetrahydrofolate | C20H23N7O7 | n10-formiltetrahidrofolato |
| 135398652 | 5,10-Methylenetetrahydrofolate | C20H23N7O6 | n5,n10-metilentetrahidrofolato |

Keys 'piridoxal fosfato' (CID 1051) and 'fosfato inorganico' (CID 1061) were added to quimica.json as aliases of images that already existed.

## Schematics (original, project-made)

SVG icons drawn for this project (generic classes and macromolecules, no specific structure). License CC0-1.0. Not chemically exact; generic depictions only.

Files: schem-glycogen.svg, schem-fattyacid.svg, schem-aminoacid.svg, schem-ketoacid.svg, schem-triglyceride.svg, schem-phospholipid.svg, schem-protein.svg, schem-lipoprotein.svg, schem-acylcoa.svg

## ChEBI (EMBL-EBI) structure depictions

Source: ChEBI structure images (SVG from the ChEBI backend, `compound/CHEBI:n/structure`), rasterised locally (Chromium, 3x), cropped and padded (10 px white margin). Licence: CC BY 4.0 per ChEBI terms (https://creativecommons.org/licenses/by/4.0/; checked 2026-12-05). Attribution: "ChEBI (EMBL-EBI)" plus the CHEBI id link; citation requested by ChEBI: Malik, A., et al. (2025), ChEBI: re-engineered for a sustainable future, Nucleic Acids Research.
Generic classes (R-group depictions) are labelled as such in manifest 'en'.

| key | en | CHEBI | file |
|---|---|---|---|
| trans-δ2-enoil-coa | trans-2-enoyl-CoA (generic class, R-group) | 50998 | trans-enoil-coa.png |
| pip3 | PIP3 (generic acyl R1/R2) | 16618 | pip3.png |
| acilcarnitina | fatty acylcarnitine (generic class) | 176911 | acilcarnitina.png |
| araquidonil-coa; acil-coa de 20 c con 4 dobles enlaces | arachidonoyl-CoA (20:4) | 15514 | araquidonil-coa.png |
| linoleico-coa | linoleoyl-CoA | 15530 | linoleico-coa.png |
| pristanoil-coa | pristanoyl-CoA | 77250 | pristanoil-coa.png |
| fitanoil-coa | phytanoyl-CoA | 15538 | fitanoil-coa.png |
| 2-hidroxifitanoil-coa | 2-hydroxyphytanoyl-CoA | 15475 | 2-hidroxifitanoil-coa.png |
| acil-coa saturado de 10 | decanoyl-CoA | 28493 | acil-coa-c10.png |
| l-3-hidroxiacil-coa; hidroxiacil-coa | (S)-3-hydroxyacyl-CoA (generic R) | 15455 | hidroxiacil-coa.png |
| 3-cetoacil-coa; β-cetoacil-coa | 3-oxoacyl-CoA (generic R) | 90726 | cetoacil-coa.png |
| enoil-coa con doble enlace cis-δ3 | cis-3-enoyl-CoA (generic R) | 27773 | enoil-coa-cis-delta3.png |
| acil-coa de 20 c con 3 insaturaciones | all-cis-icosa-8,11,14-trienoyl-CoA (20:3, DGLA; identity inferred) | 27979 | icosatrienoil-coa-20-3.png |
| ubiquinona reducida | ubiquinol-0 core (no isoprenoid tail; generic CoQ depiction) | 60899 | ubiquinol.png |
| fmn oxidado | FMN | 17621 | fmn-oxidado.png |
| fmn reducido | FMNH2 | 16048 | fmn-reducido.png |
| brazo de lipoamida oxidado | lipoamide | 17460 | lipoamida.png |
| brazo reducido de la lipoamida | dihydrolipoamide | 17694 | dihidrolipoamida.png |
| aldehido unido a tpp-e1 | 2-(1-hydroxyethyl)thiamine diphosphate | 978 | hidroxietil-tpp.png |
| acidos biliares secundarios desoxicolico; acido desoxicolico | deoxycholic acid | 28834 | desoxicolico.png |
| estercobilina | stercobilin | 26756 | estercobilina.png |
| urobilina | urobilin | 36378 | urobilina.png |
| precursor con doble enlace c24–c25 en la cadena lateral | desmosterol (identity inferred from text) | 17737 | desmosterol.png |
| maltotriosa/maltosa | composite: maltotriose + maltose | 61993, 17306 | maltotriosa-maltosa.png |
| nadh/fadh₂ | composite: NADH + FADH2 | 16908, 17877 | nadh-fadh2.png |
| propionil-coa e isobutiril-coa | composite: propionyl-CoA + isobutyryl-CoA | 15539, 15479 | propionil-isobutiril-coa.png |

Alias: 'pi en la matriz' reuses assets/extra/pi.png (PubChem entry above).

## no_image

Unresolved, with reason (as of the ChEBI/Wikimedia pass):

- semiquinona / ubisemiquinona: no structure entry found in ChEBI or Wikidata
- dextrina: ill-defined polysaccharide mixture
- disacáridos, monosacáridos, oxiesteroles, ácidos biliares primarios, acil-CoA de cadena genérica (acortado, elongado, dos carbonos menos): generic classes, no single structure
- intermedio hidroxilado en C-17 / C-21, intermedio de la vía del cortisol: steroid intermediates not identifiable from text
- H+, Fe2+, Fe3+, Ca2+, K+: ions, no structure (label only)
- ETF reducida, citocromo c / citocromo a reducido, insulina, glucagón, tripsina and other proteins: not small molecules
- Phrases, processes, states, lists (about 400 keys): out of scope per decision; full list in job tmp folder (unres.json)
- Wikimedia: Wikidata search for ubisemiquinone gave no structure; Commons API needs a non-default User-Agent (default returns 403). No Wikimedia images used.
