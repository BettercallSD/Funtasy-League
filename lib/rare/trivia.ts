// Hand-written football history questions — our database only knows current
// squads. Answers are fixed facts; own goals don't count as scoring.

export interface TriviaAnswer {
  id: string;
  name: string;
  /** 20 = the answer everyone gives, 100 = hardly anyone would. */
  points: number;
  /** Other things people type for the same person. */
  aliases?: string[];
}

export interface TriviaQuestion {
  id: string;
  category: "match" | "ballon";
  text: string;
  answers: TriviaAnswer[];
}

function answers(...entries: (string | [string, ...string[]])[]): Omit<TriviaAnswer, "points">[] {
  return entries.map((entry) => {
    const [name, ...aliases] = typeof entry === "string" ? [entry] : entry;
    const id = name
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    return { id, name, aliases };
  });
}

const QUESTIONS: (Omit<TriviaQuestion, "answers"> & {
  answers: Omit<TriviaAnswer, "points">[];
})[] = [
  {
    id: "bar-bay-2020",
    category: "match",
    text: "Name a goalscorer from Barcelona 2–8 Bayern (Champions League, 2020)",
    answers: answers(
      "Thomas Müller",
      "Ivan Perišić",
      "Serge Gnabry",
      "Joshua Kimmich",
      "Robert Lewandowski",
      "Philippe Coutinho",
      "Luis Suárez",
    ),
  },
  {
    id: "bra-ger-2014",
    category: "match",
    text: "Name a goalscorer from Brazil 1–7 Germany (World Cup, 2014)",
    answers: answers(
      "Thomas Müller",
      "Miroslav Klose",
      "Toni Kroos",
      "Sami Khedira",
      "André Schürrle",
      "Oscar",
    ),
  },
  {
    id: "mun-ars-2011",
    category: "match",
    text: "Name a goalscorer from Manchester United 8–2 Arsenal (2011)",
    answers: answers(
      "Danny Welbeck",
      "Ashley Young",
      "Wayne Rooney",
      "Nani",
      ["Park Ji-sung", "Ji-sung Park"],
      "Theo Walcott",
      ["Robin van Persie", "RVP"],
    ),
  },
  {
    id: "bar-psg-2017",
    category: "match",
    text: "Name a goalscorer from Barcelona 6–1 PSG (the 2017 remontada)",
    answers: answers(
      "Luis Suárez",
      "Lionel Messi",
      ["Neymar", "Neymar Jr"],
      "Sergi Roberto",
      "Edinson Cavani",
    ),
  },
  {
    id: "mil-liv-2005",
    category: "match",
    text: "Name a goalscorer from Milan 3–3 Liverpool (Istanbul, 2005)",
    answers: answers(
      "Paolo Maldini",
      "Hernán Crespo",
      "Steven Gerrard",
      "Vladimír Šmicer",
      "Xabi Alonso",
    ),
  },
  {
    id: "new-ars-2011",
    category: "match",
    text: "Name a goalscorer from Newcastle 4–4 Arsenal (2011)",
    answers: answers(
      "Theo Walcott",
      "Johan Djourou",
      ["Robin van Persie", "RVP"],
      "Joey Barton",
      "Leon Best",
      "Cheick Tioté",
    ),
  },
  {
    id: "mci-qpr-2012",
    category: "match",
    text: "Name a goalscorer from Manchester City 3–2 QPR (title decider, 2012)",
    answers: answers(
      "Pablo Zabaleta",
      "Edin Džeko",
      ["Sergio Agüero", "Kun Aguero"],
      "Djibril Cissé",
      "Jamie Mackie",
    ),
  },
  {
    id: "rma-atm-2014",
    category: "match",
    text: "Name a goalscorer from Real Madrid 4–1 Atlético (Champions League final, 2014)",
    answers: answers("Diego Godín", "Sergio Ramos", "Gareth Bale", "Marcelo", [
      "Cristiano Ronaldo",
      "CR7",
    ]),
  },
  {
    id: "fra-cro-2018",
    category: "match",
    text: "Name a goalscorer from France 4–2 Croatia (World Cup final, 2018)",
    answers: answers(
      "Antoine Griezmann",
      "Paul Pogba",
      ["Kylian Mbappé"],
      "Ivan Perišić",
      "Mario Mandžukić",
    ),
  },
  {
    id: "ballon-2000-2025",
    category: "ballon",
    text: "Name a Ballon d'Or winner from 2000 to 2026",
    answers: answers(
      ["Luís Figo"],
      "Michael Owen",
      ["Ronaldo Nazário", "R9"],
      "Pavel Nedvěd",
      "Andriy Shevchenko",
      "Ronaldinho",
      "Fabio Cannavaro",
      "Kaká",
      ["Cristiano Ronaldo", "CR7"],
      "Lionel Messi",
      "Luka Modrić",
      "Karim Benzema",
      ["Rodri", "Rodrigo Hernandez"],
      "Ousmane Dembélé",
      "Harry Kane",
    ),
  },
  {
    id: "ballon-1985-1999",
    category: "ballon",
    text: "Name a Ballon d'Or winner from 1985 to 1999",
    answers: answers(
      "Michel Platini",
      "Igor Belanov",
      "Ruud Gullit",
      "Marco van Basten",
      "Lothar Matthäus",
      "Jean-Pierre Papin",
      "Roberto Baggio",
      "Hristo Stoichkov",
      "George Weah",
      "Matthias Sammer",
      ["Ronaldo Nazário", "R9"],
      "Zinedine Zidane",
      "Rivaldo",
    ),
  },
];

// How obvious each answer is, per question — see `TriviaAnswer.points`.
const POINTS: Record<string, Record<string, number>> = {
  "bar-bay-2020": {
    "Thomas Müller": 22,
    "Robert Lewandowski": 25,
    "Luis Suárez": 40,
    "Serge Gnabry": 50,
    "Philippe Coutinho": 45,
    "Joshua Kimmich": 75,
    "Ivan Perišić": 90,
  },
  "bra-ger-2014": {
    "Miroslav Klose": 22,
    "Thomas Müller": 25,
    "Toni Kroos": 35,
    "André Schürrle": 55,
    Oscar: 75,
    "Sami Khedira": 90,
  },
  "mun-ars-2011": {
    "Wayne Rooney": 20,
    "Robin van Persie": 35,
    "Ashley Young": 45,
    Nani: 55,
    "Theo Walcott": 65,
    "Danny Welbeck": 75,
    "Park Ji-sung": 95,
  },
  "bar-psg-2017": {
    Neymar: 22,
    "Lionel Messi": 25,
    "Sergi Roberto": 40,
    "Luis Suárez": 50,
    "Edinson Cavani": 75,
  },
  "mil-liv-2005": {
    "Steven Gerrard": 20,
    "Paolo Maldini": 45,
    "Xabi Alonso": 50,
    "Hernán Crespo": 65,
    "Vladimír Šmicer": 95,
  },
  "new-ars-2011": {
    "Robin van Persie": 22,
    "Theo Walcott": 35,
    "Cheick Tioté": 30,
    "Joey Barton": 45,
    "Johan Djourou": 90,
    "Leon Best": 95,
  },
  "mci-qpr-2012": {
    "Sergio Agüero": 22,
    "Edin Džeko": 30,
    "Pablo Zabaleta": 65,
    "Djibril Cissé": 100,
    "Jamie Mackie": 100,
  },
  "rma-atm-2014": {
    "Sergio Ramos": 20,
    "Cristiano Ronaldo": 25,
    "Gareth Bale": 35,
    Marcelo: 70,
    "Diego Godín": 85,
  },
  "fra-cro-2018": {
    "Kylian Mbappé": 20,
    "Antoine Griezmann": 30,
    "Paul Pogba": 40,
    "Mario Mandžukić": 65,
    "Ivan Perišić": 75,
  },
  "ballon-2000-2025": {
    "Lionel Messi": 20,
    "Cristiano Ronaldo": 22,
    "Luka Modrić": 30,
    "Harry Kane": 32,
    "Ousmane Dembélé": 35,
    Ronaldinho: 45,
    "Karim Benzema": 45,
    Rodri: 55,
    Kaká: 60,
    "Ronaldo Nazário": 60,
    "Michael Owen": 80,
    "Luís Figo": 80,
    "Fabio Cannavaro": 85,
    "Andriy Shevchenko": 90,
    "Pavel Nedvěd": 100,
  },
  "ballon-1985-1999": {
    "Zinedine Zidane": 20,
    "Ronaldo Nazário": 25,
    "Marco van Basten": 40,
    "Michel Platini": 40,
    Rivaldo: 50,
    "Ruud Gullit": 55,
    "Roberto Baggio": 55,
    "George Weah": 50,
    "Lothar Matthäus": 65,
    "Hristo Stoichkov": 75,
    "Jean-Pierre Papin": 85,
    "Matthias Sammer": 95,
    "Igor Belanov": 100,
  },
};

export const TRIVIA: TriviaQuestion[] = QUESTIONS.map((question) => ({
  ...question,
  answers: question.answers.map((answer) => ({
    ...answer,
    points: POINTS[question.id]?.[answer.name] ?? 50,
  })),
}));

export function getTrivia(filter: unknown): TriviaQuestion | null {
  const id = (filter as { triviaId?: unknown } | null)?.triviaId;
  return TRIVIA.find((question) => question.id === id) ?? null;
}
