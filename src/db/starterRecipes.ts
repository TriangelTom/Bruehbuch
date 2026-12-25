import type { Recipe, RecipeKind, RecipeStep } from './types'

const DOUBLE_SHOT = '1 doppelter Espresso (18 g Kaffee, 36 g in der Tasse)'
const BOTTLE =
  'Abkühlen lassen und in eine saubere, heiß ausgespülte Flasche füllen. Hält im Kühlschrank etwa 2 Wochen.'

const step = (text: string, timerSeconds: number | null = null): RecipeStep => ({ text, timerSeconds })
const pullShot = (text = 'Doppelten Espresso beziehen und bei 36 g stoppen.') => step(text, 28)

function recipe(
  key: string,
  name: string,
  method: RecipeKind,
  description: string,
  ingredients: string[],
  steps: RecipeStep[],
): Recipe {
  return {
    // Feste ID und updatedAt 0: Beim Zusammenführen gibt es keine Doppelten, und bearbeitete Fassungen gewinnen.
    id: `starter-${key}`,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    name,
    method,
    description,
    ingredients,
    steps,
    favorite: false,
    builtIn: true,
    sourceBrewId: null,
  }
}

export function starterRecipes(): Recipe[] {
  return [
    recipe('espresso', 'Espresso', 'espresso', 'Der doppelte Espresso als Grundlage für fast alles andere.', [
      '18 g Kaffee, fein gemahlen',
    ], [
      step('Maschine mit eingesetztem Siebträger gut aufheizen, Tasse vorwärmen.'),
      step('18 g mahlen, gleichmäßig verteilen und gerade tampen.'),
      pullShot('Tasse auf die Waage stellen und Bezug starten. Bei 36 g stoppen, Ziel sind 25 bis 30 Sekunden.'),
      step('Umrühren und gleich trinken.'),
    ]),
    recipe('cappuccino', 'Cappuccino', 'espresso', 'Espresso mit cremigem Milchschaum, für eine Tasse mit etwa 200 ml.', [
      DOUBLE_SHOT,
      '130 ml kalte Milch',
    ], [
      pullShot('Doppelten Espresso in eine vorgewärmte Tasse beziehen und bei 36 g stoppen.'),
      step('Milch aufschäumen: erst Luft ziehen, dann rollen lassen, bis das Kännchen gerade zu heiß zum Anfassen wird.'),
      step('Kännchen kurz aufklopfen und schwenken, bis die Milch glänzt.'),
      step('Zügig in den Espresso gießen, sodass oben etwa 1 cm Schaum bleibt.'),
    ]),
    recipe('flat-white', 'Flat White', 'espresso', 'Kräftiger als ein Cappuccino, mit sehr feinem, flachem Schaum.', [
      DOUBLE_SHOT,
      '110 ml kalte Milch',
    ], [
      pullShot('Doppelten Espresso in eine Tasse mit etwa 160 ml beziehen und bei 36 g stoppen.'),
      step('Milch nur kurz Luft ziehen lassen, dann rollen lassen. Sie soll wie flüssige Farbe glänzen.'),
      step('Kännchen schwenken und die Milch in einem dünnen, gleichmäßigen Strahl eingießen.'),
    ]),
    recipe('latte-macchiato', 'Latte Macchiato', 'espresso', 'Drei Schichten im hohen Glas: Milch, Espresso, Schaum.', [
      DOUBLE_SHOT,
      '220 ml kalte Milch',
    ], [
      step('Milch mit viel Schaum aufschäumen und in ein hohes Glas geben.'),
      pullShot('Doppelten Espresso in ein kleines Kännchen beziehen. Währenddessen setzt sich der Milchschaum oben ab.'),
      step('Espresso langsam über einen Löffelrücken durch den Schaum gießen, dann bleiben die Schichten sichtbar.'),
    ]),
    recipe('americano', 'Americano', 'espresso', 'Espresso mit heißem Wasser verlängert.', [
      DOUBLE_SHOT,
      '120 ml heißes Wasser (90 °C)',
    ], [
      step('Heißes Wasser in die Tasse geben.'),
      pullShot('Doppelten Espresso direkt auf das Wasser beziehen und bei 36 g stoppen. So bleibt die Crema oben.'),
      step('Probieren und nach Geschmack mehr Wasser zugeben.'),
    ]),
    recipe('espresso-tonic', 'Espresso Tonic', 'espresso', 'Herb, spritzig und kalt. Passt gut zu helleren, fruchtigen Bohnen.', [
      DOUBLE_SHOT,
      '150 ml kaltes Tonic Water',
      '1 Handvoll Eiswürfel',
      '1 Scheibe Zitrone oder Orange',
    ], [
      pullShot('Doppelten Espresso beziehen und kurz abkühlen lassen.'),
      step('Glas mit Eiswürfeln füllen und das Tonic am Rand entlang eingießen.'),
      step('Espresso sehr langsam darübergießen, sonst schäumt es über.'),
      step('Mit der Fruchtscheibe servieren.'),
    ]),
    recipe('iced-latte', 'Iced Latte', 'espresso', 'Kalter Milchkaffee, in zwei Minuten fertig.', [
      DOUBLE_SHOT,
      '150 ml kalte Milch',
      '1 Handvoll Eiswürfel',
    ], [
      pullShot(),
      step('Glas mit Eiswürfeln füllen und die kalte Milch zugeben.'),
      step('Espresso darübergießen und umrühren.'),
    ]),
    recipe('affogato', 'Affogato', 'espresso', 'Nachtisch und Kaffee in einem.', [
      DOUBLE_SHOT,
      '1 bis 2 Kugeln Vanilleeis',
    ], [
      step('Eis in ein vorgekühltes Glas oder Schälchen geben.'),
      pullShot(),
      step('Den heißen Espresso über das Eis gießen und sofort servieren.'),
    ]),
    recipe('pour-over', 'Pour Over', 'pourover', 'Klarer Filterkaffee von Hand, in etwa drei Minuten.', [
      '18 g Kaffee, mittel gemahlen',
      '300 g Wasser (90 °C, bei hellen Röstungen 100 °C)',
      '1 Papierfilter',
    ], [
      step('Filter einlegen und mit heißem Wasser spülen. Das wärmt auch Keramikfilter und Kanne vor. Spülwasser wegschütten.'),
      step('Kaffee einfüllen, flach rütteln und die Waage auf null stellen.'),
      step('Blooming: 45 g Wasser aufgießen, bis alles nass ist, und warten.', 40),
      step('Langsam in Kreisen bis 150 g aufgießen.', 35),
      step('Weiter bis 300 g aufgießen.', 45),
      step('Durchlaufen lassen. Insgesamt sind 2:30 bis 3:30 Minuten gut.', 60),
      step('Kanne schwenken und servieren.'),
    ]),
    recipe('iced-pour-over', 'Iced Pour Over', 'pourover', 'Heiß gebrüht und direkt auf Eis abgekühlt, das hält die Aromen frisch.', [
      '18 g Kaffee, etwas feiner als für Pour Over',
      '160 g Wasser (90 °C, bei hellen Röstungen 100 °C)',
      '110 g Eiswürfel',
      '1 Papierfilter',
    ], [
      step('Filter spülen und das Spülwasser wegschütten.'),
      step('Eiswürfel in die Kanne geben, Kaffee in den Filter füllen und die Waage auf null stellen.'),
      step('Blooming: 40 g Wasser aufgießen und warten.', 40),
      step('Langsam in Kreisen bis 160 g aufgießen.', 50),
      step('Durchlaufen lassen.', 50),
      step('Kanne schwenken, bis der Kaffee kalt ist, und auf frischem Eis servieren.'),
    ]),
    recipe('vanilla-syrup', 'Vanillesirup', 'syrup', 'Der Klassiker für Latte und Cappuccino. Ergibt etwa 300 ml, 2 bis 3 TL pro Tasse.', [
      '200 g Zucker',
      '200 ml Wasser',
      '1 Vanilleschote (oder 2 TL Vanilleextrakt)',
    ], [
      step('Vanilleschote längs aufschneiden und das Mark herauskratzen.'),
      step('Zucker, Wasser, Mark und Schote in einem Topf unter Rühren aufkochen, bis sich der Zucker gelöst hat.'),
      step('Bei kleiner Hitze leise köcheln lassen.', 300),
      step('Vom Herd nehmen und zugedeckt mindestens 30 Minuten ziehen lassen. Vanilleextrakt erst jetzt einrühren.'),
      step(`Schote herausnehmen. ${BOTTLE}`),
    ]),
    recipe('caramel-syrup', 'Karamellsirup', 'syrup', 'Kräftig und leicht herb. Ergibt etwa 250 ml, 2 bis 3 TL pro Tasse.', [
      '200 g Zucker',
      '150 ml heißes Wasser',
      '1 Prise Salz',
    ], [
      step('Zucker in einem hohen, trockenen Topf bei mittlerer Hitze schmelzen. Nicht rühren, nur den Topf schwenken.'),
      step('Sobald der Zucker bernsteinfarben ist, sofort vom Herd nehmen. Wird er dunkler, schmeckt er bitter.'),
      step('Vorsichtig: Das heiße Wasser in kleinen Schlucken zugeben. Es spritzt und dampft stark, also Abstand halten.'),
      step('Zurück auf den Herd stellen und unter Rühren leise köcheln lassen, bis sich alles gelöst hat.', 180),
      step(`Salz einrühren. ${BOTTLE}`),
    ]),
    recipe('cinnamon-syrup', 'Zimtsirup', 'syrup', 'Warm und würzig, gut im Cappuccino. Ergibt etwa 300 ml, 2 bis 3 TL pro Tasse.', [
      '200 g brauner Zucker',
      '200 ml Wasser',
      '3 Zimtstangen',
    ], [
      step('Zucker, Wasser und Zimtstangen in einem Topf unter Rühren aufkochen, bis sich der Zucker gelöst hat.'),
      step('Bei kleiner Hitze leise köcheln lassen.', 600),
      step('Vom Herd nehmen und zugedeckt etwa 1 Stunde ziehen lassen.'),
      step(`Zimtstangen herausnehmen. ${BOTTLE}`),
    ]),
  ]
}
