// Built-in playlists for jazz students, matched by title (composer breaks ties) against the
// library when scripts/build-data.ts builds public/data/library.json. Order is kept.

/** a title, or a title and its composer */
export type Entry = string | [title: string, composer: string]

export interface CuratedPlaylist {
  id: string
  name: string
  source: string // where the list comes from, linked in the playlist header
  sourceLabel: string
  /** a line under the playlist header, e.g. a tune from the source that isn't in the library */
  note?: string
  /** take at most this many matched songs (the list may hold spares to fill gaps) */
  take?: number
  songs: Entry[]
}

export const CURATED: CuratedPlaylist[] = [
  {
    // Peter Martin plays 57 standards back to back in about seven minutes (video order; his own
    // closing tune, "Cuba...New Orleans", isn't one of them). "Crazeology" (Benny Harris) is not
    // in the library, so the list has 56. The id keeps the old "57" so links and copies still work.
    id: 'open-studio-57',
    name: 'Open Studio: Essential Standards',
    source: 'https://www.youtube.com/watch?v=FFhVfj22LG4',
    sourceLabel: 'Watch the Open Studio video',
    note: "56 of the video's 57 tunes: Crazeology isn't in the library",
    songs: [
      ['A Foggy Day', 'George Gershwin'],
      ['It Could Happen to You', 'Jimmy Van Heusen'],
      ['What Is This Thing Called Love', 'Cole Porter'],
      ['In a Mellow Tone', 'Duke Ellington'],
      ['All Blues', 'Miles Davis'],
      ['I Thought About You', 'Jimmy Van Heusen'],
      ['Triste', 'Antonio Carlos Jobim'],
      ['If I Should Lose You', 'Ralph Rainger'],
      ['All the Things You Are', 'Jerome Kern'],
      ["It Don't Mean a Thing (If It Ain't Got That Swing)", 'Duke Ellington'],
      ["Take the 'A' Train", 'Billy Strayhorn'],
      ['Have You Met Miss Jones?', 'Richard Rodgers'],
      ['Alone Together', 'Arthur Schwartz'],
      ['Just Friends', 'John Klenner'],
      ['The Saint Louis Blues', 'W. C. Handy'],
      ['Summertime', 'George Gershwin'],
      ['The Girl from Ipanema', 'Antonio Carlos Jobim'],
      ['A Night in Tunisia', 'Dizzy Gillespie'],
      ['Lullaby of Birdland', 'George Shearing'],
      ['Stella by Starlight', 'Victor Young'],
      ['Giant Steps', 'John Coltrane'],
      ['Autumn Leaves', 'Joseph Kosma'],
      ['Minority', 'Gigi Gryce'],
      ['Stardust', 'Hoagy Carmichael'],
      ['Four', 'Miles Davis'],
      ["Billie's Bounce", 'Charlie Parker'],
      ['Misty', 'Erroll Garner'],
      ['Stablemates', 'Benny Golson'],
      ['Footprints', 'Wayne Shorter'],
      ['Blame It on My Youth', 'Oscar Levant'],
      ["Monk's Dream", 'Thelonious Monk'],
      ['St. Thomas', 'Sonny Rollins'],
      ['Flamenco Sketches', 'Miles Davis'],
      ['Body and Soul', 'Johnny Green'],
      ['Moonglow', 'Will Hudson'],
      ['So What', 'Miles Davis'],
      ['Evidence', 'Thelonious Monk'],
      ['Bye Bye Blackbird', 'Ray Henderson'],
      ['My Funny Valentine', 'Richard Rodgers'],
      ['Ruby, My Dear', 'Thelonious Monk'],
      ['Emily', 'Johnny Mandel'],
      ['C Jam Blues', 'Duke Ellington'],
      ['There Is No Greater Love', 'Isham Jones'],
      ['Round Midnight', 'Thelonious Monk'],
      ['Embraceable You', 'George Gershwin'],
      ['Cantaloupe Island', 'Herbie Hancock'],
      ["Now's the Time", 'Charlie Parker'],
      ['Out of Nowhere', 'Johnny Green'],
      ['Donna Lee', 'Charlie Parker'],
      ['Caravan', 'Duke Ellington'],
      ['Oleo', 'Sonny Rollins'],
      ['One Finger Snap', 'Herbie Hancock'],
      ['On Green Dolphin Street', 'Bronisław Kaper'],
      ['Dolphin Dance', 'Herbie Hancock'],
      ['Cherokee', 'Ray Noble'],
      ['Crazeology', 'Benny Harris'],
      ['Daahoud', 'Clifford Brown'],
    ],
  },
  {
    // The most recorded standards, in rank order, from jazzstandards.com's ranking
    // (https://www.jazzstandards.com/compositions/index.htm and index2.htm, read 2026-12-05).
    // Ranks past 100 are spares: the first 100 found in the library are kept.
    id: 'top-100',
    name: 'Top 100 Jazz Standards',
    source: 'https://www.jazzstandards.com/compositions/index.htm',
    sourceLabel: 'Ranking from jazzstandards.com',
    take: 100,
    songs: [
      "Body and Soul", "All the Things You Are", "Summertime", "'Round Midnight", "I Can't Get Started (with You)", // 1-5
      "My Funny Valentine", "Lover Man (Oh, Where Can You Be?)", "What Is This Thing Called Love?", "Yesterdays", "Stella By Starlight", // 6-10
      "Autumn Leaves (Les Feuilles Mortes)", "Star Dust", "Willow Weep for Me", "What's New?", "Honeysuckle Rose", // 11-15
      "Sweet Georgia Brown", "Caravan", "The Man I Love", "In a Sentimental Mood", "St Louis Blues", // 16-20
      "How High the Moon", "Oh, Lady Be Good!", "Take the \"A\" Train", "Embraceable You", "On Green Dolphin Street", // 21-25
      "Tenderly", "The Way You Look Tonight", "These Foolish Things", "I'll Remember April", "Love for Sale", // 26-30
      "Sophisticated Lady", "Ain't Misbehavin'", "Night and Day", "After You've Gone", "Laura", // 31-35
      "Lush Life", "Sweet Lorraine", "Don't Blame Me", "Cherokee (Indian Love Song)", "Night in Tunisia", // 36-40
      "Indiana (Back Home Again in Indiana)", "You Go to My Head", "There Will Never Be Another You", "Georgia on My Mind", "Satin Doll", // 41-45
      "Prelude to a Kiss", "I Should Care", "Stompin' At the Savoy", "How Deep Is the Ocean?", "I Cover the Waterfront", // 46-50
      "Come Rain or Come Shine", "There Is No Greater Love", "You Don't Know What Love Is", "But Not for Me", "On the Sunny Side of the Street", // 51-55
      "Misty", "Love Is Here to Stay", "Perdido", "Tea for Two", "It Could Happen to You", // 56-60
      "I Got It Bad (and That Ain't Good)", "Skylark", "Over the Rainbow", "The Nearness of You", "If I Had You", // 61-65
      "(I Don't Stand A) Ghost of a Chance", "Angel Eyes", "Out of Nowhere", "Lover Come Back to Me", "Darn That Dream", // 66-70
      "All of Me", "More Than You Know", "I Got Rhythm", "Just One of Those Things", "Mean to Me", // 71-75
      "September Song", "Someone to Watch Over Me", "I've Found a New Baby", "Polka Dots and Moonbeams", "Easy Living", // 76-80
      "Pennies from Heaven", "I Didn't Know What Time It Was", "Memories of You", "It Don't Mean a Thing", "Just Friends", // 81-85
      "They Can't Take That Away from Me", "Star Eyes", "A Foggy Day", "Alone Together", "Just You, Just Me", // 86-90
      "My Romance", "Things Ain't What They Used to Be", "Do Nothin' Till You Hear from Me", "Blue Moon", "I Surrender Dear", // 91-95
      "You Stepped Out of a Dream", "My One and Only Love", "'S Wonderful!", "Smoke Gets in Your Eyes", "Here's That Rainy Day", // 96-100
      "My Old Flame", "Everything Happens to Me", "My Foolish Heart", "Don't Get Around Much Anymore", "Undecided", // 101-105
      "Stormy Weather (Keeps Rainin' All the Time)", "The Very Thought of You", "I Thought About You", "Avalon", "Mack the Knife", // 106-110
      "For All We Know", "Billie's Bounce", "Exactly Like You", "It Might As Well Be Spring", "Nature Boy", // 111-115
      "I Remember You", "Goodbye", "Lover", "I Love You", "Speak Low", // 116-120
      "Autumn in New York", "Easy to Love", "This Can't Be Love", "Little Girl Blue", "East of the Sun (and West of the Moon)", // 121-125
      "Bye Bye Blackbird", "If You Could See Me Now", "Moonglow", "Blue Skies", "April in Paris", // 126-130
    ],
  },
  {
    // learnjazzstandards.com (read 2026-12-05): "20 Easy Jazz Standards You Need To Know To Start
    // Learning Jazz", then the tunes of "10 Jazz Standards That Will Make Learning Jazz Easier"
    // (https://www.learnjazzstandards.com/blog/learning-jazz/jazz-advice/10-jazz-standards-will-make-learning-jazz-easier/)
    // that the first list doesn't have. "Lester Leaps In" (Lester Young) is not in the library, so
    // the list has 27 of these 28.
    id: 'first-tunes',
    name: 'First Tunes for Beginners',
    source: 'https://www.learnjazzstandards.com/blog/20-easy-jazz-standards/',
    sourceLabel: 'Lists from learnjazzstandards.com',
    songs: [
      ['All Blues', 'Miles Davis'],
      ['Autumn Leaves', 'Joseph Kosma'],
      ['Blue Monk', 'Thelonious Monk'],
      ['Blue Bossa', 'Kenny Dorham'],
      ["Bag's Groove", 'Milt Jackson'],
      ['C Jam Blues', 'Duke Ellington'],
      ['Cold Duck Time', 'Eddie Harris'],
      ['Doxy', 'Sonny Rollins'],
      ['Fly Me to the Moon', 'Bart Howard'],
      ['Mack the Knife', 'Kurt Weill'],
      ['Lester Leaps In', 'Lester Young'],
      ['Mr. P.C.', 'John Coltrane'],
      ['My Little Suede Shoes', 'Charlie Parker'],
      ['Song for My Father', 'Horace Silver'],
      ['St. Thomas', 'Sonny Rollins'],
      ['Summertime', 'George Gershwin'],
      ['There Is No Greater Love', 'Isham Jones'],
      ['Watermelon Man', 'Herbie Hancock'],
      ['Work Song', 'Nat Adderley'],
      ['What Is This Thing Called Love', 'Cole Porter'],
      ['All the Things You Are', 'Jerome Kern'],
      ['So What', 'Miles Davis'],
      ['It Could Happen to You', 'Jimmy Van Heusen'],
      ['Sweet Georgia Brown', 'Ben Bernie'],
      ['All of Me', 'Gerald Marks'],
      ['On Green Dolphin Street', 'Bronisław Kaper'],
      ['Stella by Starlight', 'Victor Young'],
      ['Have You Met Miss Jones?', 'Richard Rodgers'],
    ],
  },
]
