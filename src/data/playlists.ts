// Built-in playlists for jazz students, matched by title (composer breaks ties) against the
// library when scripts/build-data.ts builds public/data/library.json. Order is kept.

/** a title, or a title and its composer */
export type Entry = string | [title: string, composer: string]

export interface CuratedPlaylist {
  id: string
  name: string
  source?: string // where the list comes from, linked in the playlist header
  sourceLabel?: string
  /** a line under the playlist header, e.g. a tune from the source that isn't in the library */
  note?: string
  /** "How this list was made": paragraphs shown under a disclosure in the header */
  about?: string[]
  /** the sources named in `about`, linked below it */
  sources?: { label: string; url: string }[]
  /** take at most this many matched songs (the list may hold spares to fill gaps) */
  take?: number
  songs: Entry[]
}

export const CURATED: CuratedPlaylist[] = [
  {
    // Ranked by how often tunes get called at jam sessions, across 12 sources (see `about`).
    // Built 2026-12-07 with ~/tmp/jamlist/scripts/rank.ts: each source maps a tune to 0..1, the
    // score is the weighted sum. Comments give the overall rank; ranks missing here are tunes the
    // library lacks (named in `about`).
    id: 'jam-200',
    name: 'Jam Session Top 200',
    note: "Ranked: the most called tune comes first",
    about: [
      "Ranked from most to least called at jazz jam sessions. The ranking combines 12 sources from London, New York, Montreal, Japan and the US: a log of 2,038 tune calls at 160 London jam sessions, gigs and rehearsals, jam lists from working musicians and session leaders, the scored 100 Must-Know Tune Consensus List credited to eight jazz musicians, jam threads on a jazz guitar forum and Reddit, two popular must-know lists and recording counts.",
      "Each source gives a tune a value from 0 to 1. London call counts are log scaled, so Recordame's 52 calls are 1 and a single call is 0.17. The consensus list uses its scores. The Japanese jam guide's \"often\", \"sometimes\" and \"rarely\" become 1, 0.6 and 0.3. Tunes Matteo Prefumo marks as called most often in New York get 1, the rest of his 101 get 0.5. A tune on a jam list without scores or tiers gets 1. The two must-know lists, the forum and Reddit threads (only tunes named in at least two threads) and the recording counts weigh half. A tune's score is the sum, so a tune called everywhere beats one loved by a single scene, and ties go to the tune named by more sources, then the one called more in London, then the more recorded one, then by title.",
      "Read the top 100 as solid and the rest as a guide: past about rank 120 most tunes come from one or two sources, and every city has its own favorites. Researched December 2026.",
      "Five tunes that rank in the top 205 aren't in the library yet, so they are skipped: Blue Train, Lester Leaps In, Birdlike, Blue Seven and One for Daddy-O.",
    ],
    sources: [
      { label: "London jam calls, 2019 to 2021 (standardrepertoire.com)", url: "https://standardrepertoire.com/pages/the-top-25-jazz-standards.html" },
      { label: "100 Must-Know Tune Consensus List (eight jazz musicians)", url: "https://neffmusic.com/blog/2017/05/100-must-know-tune-consensus-list" },
      { label: "The Off-beat Guide to 1001 Jam-Session Tunes (Japan)", url: "https://www.stb.tsukuba.ac.jp/~jazz/material/jam-tunes/a-d.htm" },
      { label: "Matteo Prefumo: 101 standards from New York jams", url: "https://www.matteoprefumo.com/jazz-standards-you-must-know-for-a-jam-session/" },
      { label: "Alisdair MacRae Birch: Top Jazz Jam Session Tunes", url: "https://alisdair.com/educator/essential_tunes.html" },
      { label: "Marc-André Seguin: common Montreal jam session songs", url: "https://learn.jazzguitarlessons.net/blog/jazz-jam-session-and-common-tunes" },
      { label: "Mark Rapp: Top 10 jazz standards (South Carolina Public Radio)", url: "https://www.southcarolinapublicradio.org/show/rapp-on-jazz/2025-09-25/rapp-on-jazz-top-10-jazz-standards" },
      { label: "jazzguitar.be: most often called tunes at jazz jams", url: "https://www.jazzguitar.be/forum/bandstand/13133-most-often-called-tunes-jazz-jams.html" },
      { label: "Reddit: must-know standards for a jam session (r/jazzdrums)", url: "https://www.reddit.com/comments/1wn19k1" },
      { label: "Learn Jazz Standards: 50 must-know standards", url: "https://www.learnjazzstandards.com/blog/50-jazz-standards-you-need-to-know/" },
      { label: "Jazzfuel: 50 essential standards", url: "https://jazzfuel.com/essential-jazz-standards/" },
      { label: "jazzstandards.com: top 300 by recordings", url: "https://www.jazzstandards.com/compositions/index.htm" },
    ],
    songs: [
      ["Autumn Leaves", "Joseph Kosma"], // 1
      ["There Will Never Be Another You", "Harry Warren"], // 2
      ["All The Things You Are", "Jerome Kern"], // 3
      ["Stella By Starlight", "Victor Young"], // 4
      ["What Is This Thing Called Love", "Cole Porter"], // 5
      ["Blue Bossa", "Kenny Dorham"], // 6
      ["Take The A Train", "Billy Strayhorn"], // 7
      ["So What", "Miles Davis"], // 8
      ["Billie's Bounce", "Charlie Parker"], // 9
      ["Body And Soul", "Johnny Green"], // 10
      ["My Funny Valentine", "Richard Rodgers"], // 11
      ["How High The Moon", "Morgan Lewis"], // 12
      ["Summertime", "George Gershwin"], // 13
      ["Satin Doll", "Strayhorn-Ellington"], // 14
      ["Just Friends", "John Klenner"], // 15
      ["Cherokee", "Ray Noble"], // 16
      ["Misty", "Erroll Garner"], // 17
      ["There Is No Greater Love", "Isham Jones"], // 18
      ["Straight No Chaser", "Thelonious Monk"], // 19
      ["Have You Met Miss Jones?", "Richard Rodgers"], // 20
      ["On Green Dolphin Street", "Bronislau Kaper"], // 21
      ["In a Sentimental Mood", "Duke Ellington"], // 22
      ["Footprints", "Wayne Shorter"], // 23
      ["Softly, As In A Morning Sunrise", "Sigmund Romberg"], // 24
      ["Solar", "Miles Davis"], // 25
      ["Days Of Wine And Roses", "Henry Mancini"], // 26
      ["Four", "Miles Davis"], // 27
      ["It Could Happen To You", "Jimmy Van-Heusen"], // 28
      ["The Girl From Ipanema", "Antonio-Carlos Jobim"], // 29
      ["St. Thomas", "Sonny Rollins"], // 30
      ["Confirmation", "Charlie Parker"], // 31
      ["I'll Remember April", "Raye-DePaul"], // 32
      ["Lady Bird", "Tadd Dameron"], // 33
      ["Bye Bye Blackbird", "Ray Henderson"], // 34
      ["Giant Steps", "John Coltrane"], // 35
      ["Recordame", "Joe Henderson"], // 36
      ["All Of Me", "Gerald Marks"], // 37
      ["Night And Day", "Cole Porter"], // 38
      ["Oleo", "Sonny Rollins"], // 39
      ["Now's The Time", "Charlie Parker"], // 40
      ["Blue Monk", "Thelonious Monk"], // 41
      ["Someday My Prince Will Come", "Frank Churchill"], // 42
      ["A Night In Tunisia", "Dizzy Gillespie"], // 43
      ["Alone Together", "Arthur Schwartz"], // 44
      ["Tenor Madness", "Sonny Rollins"], // 45
      ["But Not For Me", "George Gershwin"], // 46
      ["Donna Lee", "Charlie Parker"], // 47
      ["All Blues", "Miles Davis"], // 48
      ["Out Of Nowhere", "Johnny Green"], // 49
      ["Manha De Carnaval (Black Orpheus)", "Luiz Bonfa"], // 50
      ["Caravan", "Duke Ellington"], // 51
      ["C-Jam Blues", "Duke Ellington"], // 52
      ["I Hear A Rhapsody", "Fragos-Baker-Gasparre"], // 53
      ["Impressions", "John Coltrane"], // 54
      ["My One And Only Love", "Wood-Mellin"], // 55
      ["Blues For Alice", "Charlie Parker"], // 56
      ["Mr. P.C.", "John Coltrane"], // 57
      ["I Love You", "Cole Porter"], // 58
      ["Joy Spring", "Clifford Brown"], // 59
      ["Scrapple From The Apple", "Charlie Parker"], // 60
      ["Au Privave", "Charlie Parker"], // 61
      ["Love For Sale", "Cole Porter"], // 62
      ["Doxy", "Sonny Rollins"], // 63
      ["Well You Needn't", "Thelonious Monk"], // 64
      ["Invitation", "Bronislau Kaper"], // 65
      ["On The Sunny Side Of The Street", "Jimmy McHugh"], // 66
      ["Tune Up", "Miles Davis"], // 67
      ["Wave", "Antonio-Carlos Jobim"], // 68
      ["Dolphin Dance", "Herbie Hancock"], // 69
      ["Georgia On My Mind", "Hoagy Carmichael"], // 70
      ["Corcovado", "Antonio-Carlos Jobim"], // 71
      ["Beautiful Love", "Victor Young"], // 72
      ["Maiden Voyage", "Herbie Hancock"], // 73
      ["Stablemates", "Benny Golson"], // 74
      ["Bags' Groove", "Milt Jackson"], // 75
      ["Round Midnight", "Thelonious Monk"], // 76
      ["Watermelon Man", "Herbie Hancock"], // 77
      ["If I Were A Bell", "Frank Loesser"], // 78
      ["What's New", "Bob Haggard"], // 79
      ["How Insensitive", "Antonio-Carlos Jobim"], // 80
      ["Milestones (New)", "Miles Davis"], // 81
      ["Freddie Freeloader", "Miles Davis"], // 82
      ["Cantaloupe Island", "Herbie Hancock"], // 83
      ["Airegin", "Sonny Rollins"], // 84
      ["Beatrice", "Sam Rivers"], // 85
      ["I Got Rhythm", "George Gershwin"], // 86
      ["Yesterdays", "Jerome Kern"], // 87
      ["You Don't Know What Love Is", "Raye-DePaul"], // 88
      ["Darn That Dream", "Jimmy Van-Heusen"], // 89
      ["In A Mellow Tone (In A Mellotone)", "Duke Ellington"], // 90
      ["Moment's Notice", "John Coltrane"], // 91
      ["Groovin' High", "Dizzy Gillespie"], // 92
      ["One Finger Snap", "Herbie Hancock"], // 93
      ["Fly Me To The Moon", "Bart Howard"], // 94
      ["Song For My Father", "Horace Silver"], // 95
      ["Sugar", "Stanley Turrentine"], // 96
      ["Lullaby Of Birdland", "George Shearing"], // 97
      ["Afro Blue", "Mongo Santamaria"], // 98
      ["The Way You Look Tonight", "Jerome Kern"], // 99
      ["Valse Hot", "Sonny Rollins"], // 100
      ["Yardbird Suite", "Charlie Parker"], // 101
      ["Sweet Georgia Brown", "Pinkard-Casey-Bernie"], // 102
      ["Honeysuckle Rose", "Fats Waller"], // 103
      ["Sonnymoon For Two", "Sonny Rollins"], // 104
      ["Jordu", "Duke Jordan"], // 105
      ["I Mean You", "Thelonious Monk"], // 106
      ["Sandu", "Clifford Brown"], // 107
      ["Take Five", "Paul Desmond"], // 108
      ["Moanin'", "Bobby Timmons"], // 109
      ["If I Should Lose You", "Ralph Rainger"], // 110
      ["Bolivia", "Cedar Walton"], // 111
      ["The Nearness Of You", "Hoagy Carmichael"], // 112
      ["Autumn In New York", "Vernon Duke"], // 113
      ["The Chicken", "Pee-Wee Ellis"], // 115
      ["Isfahan", "Strayhorn-Ellington"], // 116
      ["Like Someone In Love", "Jimmy Van-Heusen"], // 118
      ["Ornithology", "Charlie Parker"], // 119
      ["Rhythm-a-ning", "Thelonious Monk"], // 120
      ["How Deep Is The Ocean", "Irving Berlin"], // 121
      ["Speak Low", "Kurt Weill"], // 122
      ["Come Rain Or Come Shine", "Harold Arlen"], // 123
      ["In Your Own Sweet Way", "Dave Brubeck"], // 124
      ["Desafinado", "Antonio-Carlos Jobim"], // 125
      ["I Thought About You", "Jimmy Van-Heusen"], // 126
      ["Cheryl", "Charlie Parker"], // 129
      ["Cyclic Episode", "Sam Rivers"], // 130
      ["Eternal Triangle", "Sonny Stitt"], // 131
      ["Evidence", "Thelonious Monk"], // 132
      ["I'll Close My Eyes", "Reid-Kaye"], // 133
      ["Inner Urge", "Joe Henderson"], // 134
      ["Milestones (Old)", "Miles Davis"], // 135
      ["My Ideal", "Richard Whiting"], // 136
      ["Nobody Else But Me", "Jerome Kern"], // 137
      ["A Shade Of Jade", "Joe Henderson"], // 138
      ["The Theme", "Miles Davis"], // 139
      ["Turnaround", "Ornette Coleman"], // 140
      ["Very Early", "Bill Evans"], // 141
      ["Yes And No", "Wayne Shorter"], // 142
      ["My Shining Hour", "Harold Arlen"], // 143
      ["Lover Man", "Davis-Ramirez-Sherman"], // 144
      ["Skylark", "Hoagy Carmichael"], // 145
      ["Don't Get Around Much Anymore", "Duke Ellington"], // 146
      ["Equinox", "John Coltrane"], // 147
      ["Work Song", "Nat Adderley"], // 148
      ["Little Sunflower", "Freddie Hubbard"], // 149
      ["Bemsha Swing", "Thelonious Monk"], // 150
      ["One Note Samba", "Antonio-Carlos Jobim"], // 151
      ["500 Miles High", "Chick Corea"], // 152
      ["Our Love is Here to Stay", "George Gershwin"], // 153
      ["Perdido", "Juan Tizol"], // 154
      ["Mack The Knife", "Weill-Brecht"], // 155
      ["Everything Happens To Me", "Matt Dennis"], // 156
      ["Epistrophy", "Thelonious Monk, Kenny Clarke"], // 157
      ["Polkadots And Moonbeams", "Jimmy Van-Heusen"], // 158
      ["Pent Up House", "Sonny Rollins"], // 159
      ["A Foggy Day", "George Gershwin"], // 160
      ["Do Nothin' Til You Hear From Me", "Duke Ellington"], // 161
      ["It Don't Mean A Thing", "Duke Ellington"], // 162
      ["This I Dig Of You", "Hank Mobley"], // 163
      ["Here's That Rainy Day", "Jimmy Van-Heusen"], // 164
      ["Anthropology", "Charlie Parker"], // 165
      ["I Remember You", "Victor Schertzinger"], // 166
      ["In Walked Bud", "Thelonious Monk"], // 167
      ["Moonlight In Vermont", "Karl Suessdorf"], // 168
      ["You'd Be So Nice To Come Home To", "Cole Porter"], // 169
      ["Willow Weep For Me", "Ann Ronell"], // 170
      ["E.S.P.", "Wayne Shorter"], // 171
      ["Up Jumped Spring", "Freddie Hubbard"], // 172
      ["Old Folks", "Willard Robison"], // 173
      ["I'm Old Fashioned", "Jerome Kern"], // 174
      ["Lucky Southern", "Keith Jarrett"], // 175
      ["Mercy Mercy Mercy", "Joe Zawinul"], // 176
      ["My Favorite Things", "Richard Rodgers"], // 177
      ["Twisted", "Wardell Gray"], // 178
      ["Better Git It In Your Soul", "Charles Mingus"], // 179
      ["Bohemia After Dark", "Oscar Pettiford"], // 180
      ["Lazy Bird", "John Coltrane"], // 181
      ["I Got It Bad", "Duke Ellington"], // 182
      ["Bessie's Blues", "John Coltrane"], // 183
      ["I Can't Get Started", "Vernon Duke"], // 184
      ["Angel Eyes", "Matt Dennis"], // 185
      ["That's All", "Haymes-Brandt"], // 186
      ["Bernie's Tune", "Bernie Miller"], // 187
      ["Nature Boy", "Eden Ahbez"], // 188
      ["My Romance", "Richard Rodgers"], // 189
      ["Nardis", "Miles Davis"], // 190
      ["Mood Indigo", "Duke Ellington"], // 192
      ["Embraceable You", "George Gershwin"], // 193
      ["They Can't Take That Away From Me", "George Gershwin"], // 194
      ["Tenderly", "Walter Gross"], // 195
      ["Broadway", "William-Henri-Woode"], // 196
      ["Chameleon", "Herbie Hancock"], // 197
      ["Sophisticated Lady", "Duke Ellington"], // 198
      ["Ain't Misbehavin'", "Fats Waller"], // 199
      ["Falling In Love With Love", "Richard Rodgers"], // 200
      ["Woody'n You", "Dizzy Gillespie"], // 201
      ["Laura", "David Raksin"], // 202
      ["Whisper Not", "Benny Golson"], // 203
      ["Bye-Ya", "Thelonious Monk"], // 204
      ["Day By Day", "Cahn-Stordahl-Weston"], // 205
    ],
  },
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
