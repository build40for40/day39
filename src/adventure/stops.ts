import type { Design } from '../make/design'

export interface Stop {
  title: string
  number: string
  fact: string
  story: string
  world: Design['world']
  hero: Design['hero']
  maths: Design['maths']
  icon: string
  source: string
}

export const stops: Stop[] = [
  {
    title: 'Dinosaur footprints', number: '66 million years ago',
    fact: 'Long before people, dinosaurs roamed Earth. Most kinds died out about 66 million years ago.',
    story: 'Frog finds a giant footprint. “Was that you, Dragon?” Help Frog count tracks before the mud dries.',
    world: 'jungle', hero: 'frog', maths: 'count', icon: '🐾',
    source: 'https://www.nhm.ac.uk/discover/dino-directory/triceratops.html',
  },
  {
    title: 'The stone toolbox', number: '3.3 million years ago',
    fact: 'Some of the oldest stone tools we have found are about 3.3 million years old.',
    story: 'Robot’s toolbox is empty. “Let’s see what we can spot in the stones.”',
    world: 'jungle', hero: 'robot', maths: 'spot', icon: '🪨',
    source: 'https://www.si.edu/stories/human-origins-facts',
  },
  {
    title: 'Messages in clay', number: 'About 5,000 years ago',
    fact: 'People in ancient Mesopotamia pressed marks into soft clay. Some of those marks helped them keep count.',
    story: 'Dragon stamps two groups of marks into clay. Help Dragon put the groups together.',
    world: 'jungle', hero: 'dragon', maths: 'add', icon: '◆',
    source: 'https://www.britishmuseum.org/sites/default/files/2019-11/Origins-of-writing-support-notes-for-teachers_final.pdf',
  },
  {
    title: 'Pyramid builders', number: '3 great pyramids',
    fact: 'Three great pyramids stand at Giza in Egypt. Builders made them from huge stone blocks.',
    story: 'Robot makes a tiny pyramid from blocks. Help fill the frame so Robot has enough.',
    world: 'jungle', hero: 'robot', maths: 'make', icon: '▲',
    source: 'https://resources.metmuseum.org/resources/metpublications/pdf/The_Art_of_Ancient_Egypt_A_Resource_for_Educators.pdf',
  },
  {
    title: 'Pages for everyone', number: 'About 1455',
    fact: 'In Europe, Gutenberg used a press with pieces of metal type to print copies of the Bible.',
    story: 'Frog has two rows of printed marks. Tap the row with more, or tap Same if they match.',
    world: 'sea', hero: 'frog', maths: 'compare', icon: '▰',
    source: 'https://www.loc.gov/exhibits/bibles/the-gutenberg-bible.html',
  },
  {
    title: 'The little plane', number: '12 seconds',
    fact: 'In 1903, the Wright brothers’ first powered flight lasted just 12 seconds.',
    story: 'A gust blows some of Dragon’s counters away. Help work out how many are left.',
    world: 'sea', hero: 'dragon', maths: 'subtract', icon: '➤',
    source: 'https://www.nps.gov/places/12-12-seconds-that-changed-the-world.htm',
  },
  {
    title: 'To the Moon', number: '3 astronauts',
    fact: 'Three astronauts went to the Moon on Apollo 11 in 1969. Two walked on the Moon. One stayed in orbit.',
    story: 'Robot is getting the spaceship ready. Help fill its frame with stars before lift-off.',
    world: 'space', hero: 'robot', maths: 'make', icon: '★',
    source: 'https://www.nasa.gov/learning-resources/for-kids-and-students/what-was-the-apollo-program/',
  },
  {
    title: 'Moon footprints', number: '12 moonwalkers',
    fact: 'Across the Apollo missions, 12 people walked on the Moon.',
    story: 'Frog, Robot and Dragon look back at Earth. Count the last tracks to finish their time map.',
    world: 'space', hero: 'frog', maths: 'count', icon: '🐾',
    source: 'https://science.nasa.gov/moon/exploration/',
  },
]

export const badgesPerStop = 10
export const totalBadges = stops.length * badgesPerStop
