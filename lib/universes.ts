// Hand-curated watch orders for big cinematic universes (TMDB has no concept
// of these). Each universe has a RELEASE order and a STORY (in-universe
// chronological) order. Franchises that are a single TMDB "collection"
// (Matrix, Fast & Furious, ...) don't need to be listed here — they are
// pulled live from TMDB in release order.
//
// To fix or extend a list, edit the tuples below:
//   [label, year, type?, baseTitle?, when?]
//   - when: only for titles not released yet, e.g. "3 Mar 2027"
//   - type defaults to "film"
//   - baseTitle is what the title is called on TMDB when `label` adds a
//     season marker, e.g. ["Loki (Season 1)", "2021", "series", "Loki"]
// `story` lists "label|year" keys in story order.

export interface UniverseEntry {
  key: string; // "label|year"
  label: string;
  base: string;
  year: string;
  type: "film" | "series";
  // Set for titles that are not out yet, e.g. "17 Dec 2027" (shown as "Coming …").
  when?: string;
}

export interface Universe {
  id: string;
  name: string;
  blurb: string;
  storyNote?: string;
  reviewed: string;
  release: UniverseEntry[];
  story: UniverseEntry[];
}

type Tuple = [string, string, ("film" | "series")?, string?, string?];

function build(
  id: string,
  name: string,
  blurb: string,
  releaseTuples: Tuple[],
  storyKeys: string[],
  storyNote?: string
): Universe {
  const release: UniverseEntry[] = releaseTuples.map(([label, year, type, base, when]) => ({
    key: `${label}|${year}`,
    label,
    base: base ?? label,
    year,
    type: type ?? "film",
    when,
  }));
  const byKey = new Map(release.map((e) => [e.key, e]));
  const story = storyKeys.map((k) => {
    const e = byKey.get(k);
    if (!e) throw new Error(`Universe "${id}": story key not in release list: ${k}`);
    return e;
  });
  return { id, name, blurb, storyNote, reviewed: "Dec 2026", release, story };
}

const MCU = build(
  "mcu",
  "Marvel Cinematic Universe",
  "Films plus the main Disney+ and Marvel TV series.",
  [
    ["Iron Man", "2008"], ["The Incredible Hulk", "2008"], ["Iron Man 2", "2010"], ["Thor", "2011"],
    ["Captain America: The First Avenger", "2011"], ["The Avengers", "2012"], ["Iron Man 3", "2013"],
    ["Thor: The Dark World", "2013"], ["Captain America: The Winter Soldier", "2014"],
    ["Guardians of the Galaxy", "2014"], ["Agent Carter (Season 1)", "2015", "series", "Agent Carter"],
    ["Daredevil (Season 1)", "2015", "series", "Daredevil"], ["Avengers: Age of Ultron", "2015"],
    ["Ant-Man", "2015"], ["Jessica Jones (Season 1)", "2015", "series", "Jessica Jones"],
    ["Daredevil (Season 2)", "2016", "series", "Daredevil"], ["Captain America: Civil War", "2016"],
    ["Luke Cage (Season 1)", "2016", "series", "Luke Cage"], ["Doctor Strange", "2016"],
    ["Iron Fist (Season 1)", "2017", "series", "Iron Fist"], ["Guardians of the Galaxy Vol. 2", "2017"],
    ["Spider-Man: Homecoming", "2017"], ["The Defenders", "2017", "series"], ["Thor: Ragnarok", "2017"],
    ["The Punisher (Season 1)", "2017", "series", "The Punisher"], ["Black Panther", "2018"],
    ["Jessica Jones (Season 2)", "2018", "series", "Jessica Jones"], ["Avengers: Infinity War", "2018"],
    ["Luke Cage (Season 2)", "2018", "series", "Luke Cage"], ["Ant-Man and the Wasp", "2018"],
    ["Iron Fist (Season 2)", "2018", "series", "Iron Fist"], ["Daredevil (Season 3)", "2018", "series", "Daredevil"],
    ["The Punisher (Season 2)", "2019", "series", "The Punisher"], ["Captain Marvel", "2019"],
    ["Avengers: Endgame", "2019"], ["Jessica Jones (Season 3)", "2019", "series", "Jessica Jones"],
    ["Spider-Man: Far From Home", "2019"], ["WandaVision", "2021", "series"],
    ["The Falcon and the Winter Soldier", "2021", "series"], ["Loki (Season 1)", "2021", "series", "Loki"],
    ["Black Widow", "2021"], ["Shang-Chi and the Legend of the Ten Rings", "2021"], ["Eternals", "2021"],
    ["Hawkeye", "2021", "series"], ["Spider-Man: No Way Home", "2021"], ["Moon Knight", "2022", "series"],
    ["Doctor Strange in the Multiverse of Madness", "2022"], ["Ms. Marvel", "2022", "series"],
    ["Thor: Love and Thunder", "2022"], ["She-Hulk: Attorney at Law", "2022", "series"],
    ["Werewolf by Night", "2022"], ["Black Panther: Wakanda Forever", "2022"],
    ["Ant-Man and the Wasp: Quantumania", "2023"], ["Guardians of the Galaxy Vol. 3", "2023"],
    ["Secret Invasion", "2023", "series"], ["Loki (Season 2)", "2023", "series", "Loki"],
    ["The Marvels", "2023"], ["Echo", "2024", "series"], ["Deadpool & Wolverine", "2024"],
    ["Agatha All Along", "2024", "series"], ["Captain America: Brave New World", "2025"],
    ["Daredevil: Born Again (Season 1)", "2025", "series", "Daredevil: Born Again"], ["Thunderbolts*", "2025"],
    ["Ironheart", "2025", "series"], ["The Fantastic Four: First Steps", "2025"],
    ["Eyes of Wakanda", "2025", "series"], ["Wonder Man", "2026", "series"],
    ["Daredevil: Born Again (Season 2)", "2026", "series", "Daredevil: Born Again"],
    ["The Punisher: One Last Kill", "2026"], ["Spider-Man: Brand New Day", "2026"],
    ["VisionQuest", "2026", "series"], ["Avengers: Doomsday", "2026", "film", undefined, "18 Dec 2026"],
    ["Daredevil: Born Again (Season 3)", "2027", "series", "Daredevil: Born Again", "Mar 2027"],
    ["Avengers: Secret Wars", "2027", "film", undefined, "17 Dec 2027"],
  ],
  [
    "Eyes of Wakanda|2025", "Captain America: The First Avenger|2011", "Agent Carter (Season 1)|2015",
    "The Fantastic Four: First Steps|2025", "Captain Marvel|2019", "Iron Man|2008", "Iron Man 2|2010",
    "The Incredible Hulk|2008", "Thor|2011", "The Avengers|2012", "Thor: The Dark World|2013", "Iron Man 3|2013",
    "Captain America: The Winter Soldier|2014", "Guardians of the Galaxy|2014", "Guardians of the Galaxy Vol. 2|2017",
    "Daredevil (Season 1)|2015", "Jessica Jones (Season 1)|2015", "Avengers: Age of Ultron|2015", "Ant-Man|2015",
    "Daredevil (Season 2)|2016", "Luke Cage (Season 1)|2016", "Iron Fist (Season 1)|2017", "The Defenders|2017",
    "Captain America: Civil War|2016", "Black Widow|2021", "Black Panther|2018", "Spider-Man: Homecoming|2017",
    "The Punisher (Season 1)|2017", "Doctor Strange|2016", "Jessica Jones (Season 2)|2018", "Luke Cage (Season 2)|2018",
    "Iron Fist (Season 2)|2018", "Daredevil (Season 3)|2018", "Thor: Ragnarok|2017", "The Punisher (Season 2)|2019",
    "Jessica Jones (Season 3)|2019", "Ant-Man and the Wasp|2018", "Avengers: Infinity War|2018",
    "Avengers: Endgame|2019", "WandaVision|2021", "Loki (Season 1)|2021", "Loki (Season 2)|2023",
    "Deadpool & Wolverine|2024", "Shang-Chi and the Legend of the Ten Rings|2021",
    "The Falcon and the Winter Soldier|2021", "Spider-Man: Far From Home|2019", "Eternals|2021",
    "Spider-Man: No Way Home|2021", "Doctor Strange in the Multiverse of Madness|2022", "Hawkeye|2021",
    "Moon Knight|2022", "Black Panther: Wakanda Forever|2022", "Echo|2024", "She-Hulk: Attorney at Law|2022",
    "Ms. Marvel|2022", "Thor: Love and Thunder|2022", "Werewolf by Night|2022", "Ironheart|2025", "Wonder Man|2026",
    "VisionQuest|2026", "Ant-Man and the Wasp: Quantumania|2023", "Guardians of the Galaxy Vol. 3|2023",
    "Secret Invasion|2023", "The Marvels|2023", "Agatha All Along|2024",
    "Daredevil: Born Again (Season 1)|2025", "Captain America: Brave New World|2025", "Thunderbolts*|2025",
    "Daredevil: Born Again (Season 2)|2026", "The Punisher: One Last Kill|2026", "Spider-Man: Brand New Day|2026",
    "Avengers: Doomsday|2026", "Avengers: Secret Wars|2027",
  ],
  "Story order follows published chronology guides. Loki, the multiverse titles and VisionQuest are the most debated placements. Daredevil: Born Again Season 3 appears in Release order only until its story position is confirmed."
);

const DCU = build(
  "dcu",
  "DC Universe (DCU)",
  "James Gunn and Peter Safran’s rebooted DC universe, Chapter One: Gods and Monsters.",
  [
    ["Creature Commandos (Season 1)", "2024", "series", "Creature Commandos"], ["Superman", "2025"],
    ["Peacemaker (Season 2)", "2025", "series", "Peacemaker"], ["Supergirl", "2026"],
    ["Lanterns", "2026", "series"], ["Clayface", "2026"],
    ["Man of Tomorrow", "2027", "film", undefined, "9 Jul 2027"],
  ],
  [
    "Clayface|2026", "Creature Commandos (Season 1)|2024", "Superman|2025", "Peacemaker (Season 2)|2025",
    "Supergirl|2026", "Lanterns|2026",
  ],
  "Clayface comes out later but is set before Creature Commandos. Part of Lanterns is set in 2016 and part in 2026, so it is placed last. Gunn has said Creature Commandos takes place before Superman. Peacemaker Season 1 (2022) is treated as background from the earlier DCEU. Man of Tomorrow appears in Release order only until its story position is confirmed."
);

const DCEU = build(
  "dceu",
  "DC Extended Universe (DCEU)",
  "The Snyder-era and follow-up DC films, 2013–2023.",
  [
    ["Man of Steel", "2013"], ["Batman v Superman: Dawn of Justice", "2016"], ["Suicide Squad", "2016"],
    ["Wonder Woman", "2017"], ["Justice League", "2017"], ["Aquaman", "2018"], ["Shazam!", "2019"],
    ["Birds of Prey (and the Fantabulous Emancipation of One Harley Quinn)", "2020"], ["Wonder Woman 1984", "2020"],
    ["Zack Snyder's Justice League", "2021"], ["The Suicide Squad", "2021"],
    ["Peacemaker (Season 1)", "2022", "series", "Peacemaker"], ["Black Adam", "2022"],
    ["Shazam! Fury of the Gods", "2023"], ["The Flash", "2023"], ["Blue Beetle", "2023"],
    ["Aquaman and the Lost Kingdom", "2023"],
  ],
  [
    "Wonder Woman|2017", "Wonder Woman 1984|2020", "Man of Steel|2013", "Batman v Superman: Dawn of Justice|2016",
    "Suicide Squad|2016", "Birds of Prey (and the Fantabulous Emancipation of One Harley Quinn)|2020",
    "Justice League|2017", "Zack Snyder's Justice League|2021", "Aquaman|2018", "Shazam!|2019",
    "The Suicide Squad|2021", "Peacemaker (Season 1)|2022", "Black Adam|2022", "Shazam! Fury of the Gods|2023",
    "The Flash|2023", "Blue Beetle|2023", "Aquaman and the Lost Kingdom|2023",
  ],
  "Almost entirely in release order; the two Wonder Woman films are set earlier (1918 and 1984). Choose Justice League (2017) or Zack Snyder’s cut, not both."
);

const STAR_WARS = build(
  "star-wars",
  "Star Wars",
  "The Skywalker Saga and the main live-action and animated stories.",
  [
    ["Star Wars: Episode IV – A New Hope", "1977"], ["Star Wars: Episode V – The Empire Strikes Back", "1980"],
    ["Star Wars: Episode VI – Return of the Jedi", "1983"], ["Star Wars: Episode I – The Phantom Menace", "1999"],
    ["Star Wars: Episode II – Attack of the Clones", "2002"], ["Star Wars: Episode III – Revenge of the Sith", "2005"],
    ["Star Wars: The Clone Wars (Film)", "2008", "film", "Star Wars: The Clone Wars"],
    ["Star Wars: The Clone Wars (Series)", "2008", "series", "Star Wars: The Clone Wars"],
    ["Star Wars: The Force Awakens", "2015"], ["Rogue One: A Star Wars Story", "2016"],
    ["Star Wars: The Last Jedi", "2017"], ["Solo: A Star Wars Story", "2018"],
    ["The Mandalorian", "2019", "series"], ["Star Wars: The Rise of Skywalker", "2019"],
    ["Star Wars: The Bad Batch", "2021", "series"], ["The Book of Boba Fett", "2021", "series"],
    ["Obi-Wan Kenobi", "2022", "series"], ["Andor", "2022", "series"], ["Ahsoka", "2023", "series"],
    ["Star Wars: Skeleton Crew", "2024", "series"], ["The Mandalorian and Grogu", "2026"],
    ["Star Wars: Starfighter", "2027", "film", undefined, "28 May 2027"],
  ],
  [
    "Star Wars: Episode I – The Phantom Menace|1999", "Star Wars: Episode II – Attack of the Clones|2002",
    "Star Wars: The Clone Wars (Film)|2008", "Star Wars: The Clone Wars (Series)|2008",
    "Star Wars: The Bad Batch|2021", "Star Wars: Episode III – Revenge of the Sith|2005", "Solo: A Star Wars Story|2018",
    "Obi-Wan Kenobi|2022", "Andor|2022", "Rogue One: A Star Wars Story|2016",
    "Star Wars: Episode IV – A New Hope|1977", "Star Wars: Episode V – The Empire Strikes Back|1980",
    "Star Wars: Episode VI – Return of the Jedi|1983", "The Mandalorian|2019", "The Book of Boba Fett|2021",
    "Ahsoka|2023", "Star Wars: Skeleton Crew|2024", "The Mandalorian and Grogu|2026",
    "Star Wars: The Force Awakens|2015", "Star Wars: The Last Jedi|2017", "Star Wars: The Rise of Skywalker|2019",
    "Star Wars: Starfighter|2027",
  ],
  "Core stories only — animated shorts, Rebels and Resistance are left out. The Bad Batch overlaps Revenge of the Sith and runs after it. Starfighter is set about five years after The Rise of Skywalker."
);

const WIZARDING = build(
  "wizarding-world",
  "Wizarding World",
  "Harry Potter and Fantastic Beasts.",
  [
    ["Harry Potter and the Philosopher's Stone", "2001"], ["Harry Potter and the Chamber of Secrets", "2002"],
    ["Harry Potter and the Prisoner of Azkaban", "2004"], ["Harry Potter and the Goblet of Fire", "2005"],
    ["Harry Potter and the Order of the Phoenix", "2007"], ["Harry Potter and the Half-Blood Prince", "2009"],
    ["Harry Potter and the Deathly Hallows: Part 1", "2010"], ["Harry Potter and the Deathly Hallows: Part 2", "2011"],
    ["Fantastic Beasts and Where to Find Them", "2016"], ["Fantastic Beasts: The Crimes of Grindelwald", "2018"],
    ["Fantastic Beasts: The Secrets of Dumbledore", "2022"],
  ],
  [
    "Fantastic Beasts and Where to Find Them|2016", "Fantastic Beasts: The Crimes of Grindelwald|2018",
    "Fantastic Beasts: The Secrets of Dumbledore|2022", "Harry Potter and the Philosopher's Stone|2001",
    "Harry Potter and the Chamber of Secrets|2002", "Harry Potter and the Prisoner of Azkaban|2004",
    "Harry Potter and the Goblet of Fire|2005", "Harry Potter and the Order of the Phoenix|2007",
    "Harry Potter and the Half-Blood Prince|2009", "Harry Potter and the Deathly Hallows: Part 1|2010",
    "Harry Potter and the Deathly Hallows: Part 2|2011",
  ],
  "First-time viewers should start with Harry Potter in release order; Fantastic Beasts is set decades earlier."
);

const XMEN = build(
  "x-men",
  "X-Men Universe (Fox)",
  "The Fox-era X-Men, Wolverine and Deadpool films.",
  [
    ["X-Men", "2000"], ["X2: X-Men United", "2003"], ["X-Men: The Last Stand", "2006"],
    ["X-Men Origins: Wolverine", "2009"], ["X-Men: First Class", "2011"], ["The Wolverine", "2013"],
    ["X-Men: Days of Future Past", "2014"], ["Deadpool", "2016"], ["X-Men: Apocalypse", "2016"],
    ["Logan", "2017"], ["Deadpool 2", "2018"], ["Dark Phoenix", "2019"], ["The New Mutants", "2020"],
  ],
  [
    "X-Men Origins: Wolverine|2009", "X-Men: First Class|2011", "X-Men: Days of Future Past|2014",
    "X-Men: Apocalypse|2016", "Dark Phoenix|2019", "X-Men|2000", "X2: X-Men United|2003",
    "X-Men: The Last Stand|2006", "The Wolverine|2013", "Deadpool|2016", "Deadpool 2|2018",
    "The New Mutants|2020", "Logan|2017",
  ],
  "The most debated order of any universe, because Days of Future Past rewrites the timeline. This is the commonly suggested sequence; new viewers can simply watch in release order."
);

const MONSTERVERSE = build(
  "monsterverse",
  "MonsterVerse",
  "Godzilla and Kong, together.",
  [
    ["Godzilla", "2014"], ["Kong: Skull Island", "2017"], ["Godzilla: King of the Monsters", "2019"],
    ["Godzilla vs. Kong", "2021"], ["Monarch: Legacy of Monsters", "2023", "series"],
    ["Godzilla x Kong: The New Empire", "2024"],
    ["Godzilla x Kong: Supernova", "2027", "film", undefined, "2027"],
  ],
  [
    "Kong: Skull Island|2017", "Godzilla|2014", "Monarch: Legacy of Monsters|2023",
    "Godzilla: King of the Monsters|2019", "Godzilla vs. Kong|2021", "Godzilla x Kong: The New Empire|2024",
    "Godzilla x Kong: Supernova|2027",
  ],
  "Kong: Skull Island is set in 1973, well before Godzilla (2014)."
);

const CONJURING = build(
  "conjuring",
  "The Conjuring Universe",
  "Ed and Lorraine Warren’s case files and their spin-offs.",
  [
    ["The Conjuring", "2013"], ["Annabelle", "2014"], ["The Conjuring 2", "2016"], ["Annabelle: Creation", "2017"],
    ["The Nun", "2018"], ["The Curse of La Llorona", "2019"], ["Annabelle Comes Home", "2019"],
    ["The Conjuring: The Devil Made Me Do It", "2021"], ["The Nun II", "2023"], ["The Conjuring: Last Rites", "2025"],
  ],
  [
    "The Nun|2018", "Annabelle: Creation|2017", "The Nun II|2023", "Annabelle|2014", "The Conjuring|2013",
    "Annabelle Comes Home|2019", "The Curse of La Llorona|2019", "The Conjuring 2|2016",
    "The Conjuring: The Devil Made Me Do It|2021", "The Conjuring: Last Rites|2025",
  ],
  "Story order follows each film’s in-universe year, from 1952 (The Nun) to 1986 (Last Rites)."
);

const MIDDLE_EARTH = build(
  "middle-earth",
  "Middle-earth",
  "Tolkien’s world on screen.",
  [
    ["The Lord of the Rings: The Fellowship of the Ring", "2001"], ["The Lord of the Rings: The Two Towers", "2002"],
    ["The Lord of the Rings: The Return of the King", "2003"], ["The Hobbit: An Unexpected Journey", "2012"],
    ["The Hobbit: The Desolation of Smaug", "2013"], ["The Hobbit: The Battle of the Five Armies", "2014"],
    ["The Lord of the Rings: The Rings of Power", "2022", "series", "The Lord of the Rings: The Rings of Power"],
    ["The Lord of the Rings: The War of the Rohirrim", "2024"],
    ["The Lord of the Rings: The Hunt for Gollum", "2027", "film", undefined, "17 Dec 2027"],
  ],
  [
    "The Lord of the Rings: The Rings of Power|2022", "The Lord of the Rings: The War of the Rohirrim|2024",
    "The Hobbit: An Unexpected Journey|2012", "The Hobbit: The Desolation of Smaug|2013",
    "The Hobbit: The Battle of the Five Armies|2014", "The Lord of the Rings: The Hunt for Gollum|2027",
    "The Lord of the Rings: The Fellowship of the Ring|2001",
    "The Lord of the Rings: The Two Towers|2002", "The Lord of the Rings: The Return of the King|2003",
  ],
  "Most fans still prefer release order (Lord of the Rings first). The Hunt for Gollum is set between The Hobbit and The Fellowship of the Ring."
);

const GOT = build(
  "game-of-thrones",
  "Game of Thrones universe",
  "Westeros on screen.",
  [
    ["Game of Thrones", "2011", "series"],
    ["House of the Dragon", "2022", "series"],
    ["A Knight of the Seven Kingdoms", "2026", "series"],
  ],
  ["House of the Dragon|2022", "A Knight of the Seven Kingdoms|2026", "Game of Thrones|2011"],
  "House of the Dragon is set roughly 170 years before Game of Thrones, and A Knight of the Seven Kingdoms roughly 90 years before. Most fans still start with Game of Thrones."
);

const BREAKING_BAD = build(
  "breaking-bad",
  "Breaking Bad universe",
  "The story of Walter White and Saul Goodman.",
  [
    ["Breaking Bad", "2008", "series"],
    ["Better Call Saul", "2015", "series"],
    ["El Camino: A Breaking Bad Movie", "2019"],
  ],
  ["Breaking Bad|2008", "Better Call Saul|2015", "El Camino: A Breaking Bad Movie|2019"],
  "Release order is the way to watch. Better Call Saul starts years before Breaking Bad but is best enjoyed after it; El Camino continues right after the Breaking Bad finale."
);

const THE_BOYS = build(
  "the-boys",
  "The Boys universe",
  "Vought’s world of corrupt superheroes.",
  [
    ["The Boys", "2019", "series"],
    ["The Boys Presents: Diabolical", "2022", "series"],
    ["Gen V", "2023", "series"],
    ["Vought Rising", "2027", "series", undefined, "3 Mar 2027"],
  ],
  ["Vought Rising|2027", "The Boys|2019", "Gen V|2023", "The Boys Presents: Diabolical|2022"],
  "Watch The Boys first. Vought Rising (Prime Video, 3 March 2027) is a prequel set in the 1950s, so it is best saved until you have seen The Boys. Gen V happens alongside the later seasons of The Boys, and Diabolical is a set of standalone animated shorts."
);

export const UNIVERSES: Universe[] = [
  MCU, DCU, DCEU, STAR_WARS, WIZARDING, XMEN, MONSTERVERSE, CONJURING, MIDDLE_EARTH,
  GOT, BREAKING_BAD, THE_BOYS,
];

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Universes this title belongs to, plus which entries are "this title".
export function findUniverses(title: string, year: string): Array<{ universe: Universe; currentKeys: string[] }> {
  const t = norm(title);
  const out: Array<{ universe: Universe; currentKeys: string[] }> = [];
  for (const universe of UNIVERSES) {
    const currentKeys = universe.release
      .filter((e) => norm(e.base) === t && (e.type === "series" || e.year === year || !/^\d{4}$/.test(year)))
      .map((e) => e.key);
    if (currentKeys.length) out.push({ universe, currentKeys });
  }
  return out;
}
