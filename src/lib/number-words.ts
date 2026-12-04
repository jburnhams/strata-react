// The count words a learner hears, up to twenty: two ten frames hold twenty dots, and the dot and frame pictures
// say their count in words so a screen reader says "seven", not "7". Shared so every counting picture agrees.
const WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
  "twenty",
];

/** The word for `n` (0 to 20), or `undefined` above twenty, where a picture gives the numeral. */
export function numberWord(n: number): string | undefined {
  return Number.isInteger(n) && n >= 0 && n < WORDS.length ? WORDS[n] : undefined;
}
