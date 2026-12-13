/** Curriculum HTML scraped from the public vcsknights.org grade and specialist pages. */

function ul(items) {
  return `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;
}

function quote(text) {
  return `<blockquote><p>${text}</p></blockquote>`;
}

function section(title, items) {
  return `<h3>${title}</h3>${ul(items)}`;
}

const ENRICHMENT = `${section("Further curriculum enrichment", [
  "Field trips",
  "Guest speakers",
  "Service projects",
  "Reading incentive program",
  "Extracurricular activities",
])}<p><em>Physical Education, Music, Spanish, Library, and Technology are taught by specialists trained in these areas.</em></p>`;

const BLENDED_56 =
  "<p><em>Fifth and Sixth grade is a blended classroom with a rotating curriculum in Religion, Social Studies, Science, and Health. The course work provided ensures that every student experiences age-appropriate and sequential instruction across the curriculum. Please speak with your classroom teacher to identify the current year’s curriculum topics.</em></p>";

const BLENDED_78 =
  "<p><em>Seventh and Eighth grade is a blended classroom with a rotating curriculum in Religion, Social Studies, Science, and Health. The course work provided ensures that every student experiences age-appropriate and sequential instruction across the curriculum. Please speak with your classroom teacher to identify the current year’s curriculum topics.</em></p>";

export const GRADE_COPY = {
  first: `${quote("I believe that I have an obligation to share my faith, values, and morals with my students. Not only does my faith influence my teaching but working with children enhances my faith. There is no greater way to see God's creation than through the eyes of children.")}
${section("Religion", [
  "Reflect on the Catholic Church Community",
  "Learn that God is our loving Father and Creator of all things",
  "Study about Jesus, God’s Son",
  "Discover the role the Holy Spirit can have in our lives",
  "Realize that the Church is a community of people from all over the world and that we are called to serve others in need",
  "Prepare and actively participate in liturgies",
  "Celebrate and learn about Church feasts and seasons",
  "Memorize basic prayers",
])}
${section("Reading", [
  "Expand phonemic awareness",
  "Apply phonics skills to decode unknown words",
  "Utilize picture and context clues to aid in comprehension",
  "Identify 185 high-frequency words",
  "Self correct errors in oral reading",
  "Make predictions about stories",
  "Distinguish between fantasy and reality",
  "Demonstrate comprehension of text(s)",
  "State the main idea of a selection",
  "Recall pertinent story details",
  "Increase vocabulary",
  "Determine cause and effect relationships",
  "Select materials to read independently",
  "Respond to stories by relating characters and events to own life",
  "Begin reading with an appropriate degree of fluency",
])}
${section("Writing", [
  "Form manuscript letters correctly and write legibly",
  "Spell common, phonetically regular words as well as frequently used, irregular words",
  "Use correct capitalization and punctuation",
  "Write in complete sentences",
  "Create a story with a beginning, middle, and end",
])}
${section("Communication", [
  "Demonstrate active listening",
  "Express ideas clearly",
  "Process information gained from a variety of sources and ask questions as needed",
])}
${section("Mathematics", [
  "Read, write, and order whole numbers to 100",
  "Apply ordinal numbers 1st through 10th in numeric or word form",
  "Count by ones, fives and tens",
  "Demonstrate an understanding of place value to the tens place",
  "Apply with fluency sums to 9 and related subtraction facts",
  "Identify, count, and compare coins for amounts to 25 cents",
  "Generate, read, and interpret pictographs and bar graphs",
  "Extend and generate patterns",
  "Compare and order objects according to measurable attributes",
  "Tell time to the nearest hour",
  "Recognize and identify attributes of 2-dimensional geometric shapes",
  "Select an appropriate strategy for solving a problem, perform the necessary computation, and solve the problem",
])}
${section("Science", [
  "Describe the attributes and needs of living things",
  "Learn about the differences between plants and animals",
  "Classify matter as solid, liquid, or gas",
  "Discover the components of weather—air, sun, and water",
  "Learn about environmental concerns—rethinking, reusing, reducing, recycling, and rebuilding",
  "Learn about personal safety through the “Talking About Touching” program",
  "Study good dental hygiene",
  "Learn about good nutrition",
])}
${section("Social Studies", [
  "Examine civic responsibilities in the context of the school community",
  "Explore neighborhoods, characteristics of places, and basic needs",
  "Generate and read basic maps utilizing map keys",
  "Celebrate and learn about holidays and important historical figures",
])}
${section("Art", [
  "Work with a variety of media, tools, and processes",
  "Explore the art elements—line, shape, color, value, texture, form, and space",
  "Experience seasonal craft opportunities",
  "Integrate artistic expressions into many other subject areas",
])}
${ENRICHMENT}`,

  second: `${quote("My conviction that God loves each one of us, and made us for His glory is the backbone of all that I do. As a teacher my goal is that each student know they are treasured and grow into the people God created them to be. Through consistent classroom management, merciful correction and belief in each student’s capacity to learn I enable students to be responsible.")}
${section("Religion", [
  "Identify the sacraments of Baptism and Confirmation",
  "Study about the Sacrament of First Reconciliation and Eucharist",
  "Present class liturgies",
  "Experience the Sacraments of First Reconciliation and First Eucharist",
  "Discuss the lives of the Saints",
  "Learn common prayers by memory, specifically the Act of Contrition",
])}
${section("Reading", [
  "Use decoding and context clues",
  "Develop reading strategies for reading new words",
  "Identify 150 high frequency words",
  "Draw conclusions and make inferences",
  "Read aloud with fluency and expression",
  "Retell a story identifying the characters, setting and plot",
  "Identify and use the table of contents and glossary",
  "Use alphabetical order",
  "Understand and follow written directions",
  "Locate information using various resources",
])}
${section("Writing", [
  "Use prewriting, drafting, and editing skills",
  "Use proper punctuation, grammar, and capitalization",
  "Communicate ideas in writing for various purposes",
  "Practice legible manuscript handwriting transitioning into cursive writing",
  "Use proper spelling for frequently spelled words",
  "Recognize spelling patterns",
])}
${section("Communication", [
  "Use good listening skills",
  "Express ideas clearly when speaking",
  "Practice eye contact with audience",
])}
${section("Mathematics", [
  "Read, write and order numbers to 1,000",
  "Use pattern counting by 2’s and 3’s",
  "Demonstrate understanding of place value to the 100’s",
  "Add and subtract with and without regrouping",
  "Count a collection of coins up to $1.00",
  "Tell time to the quarter hour",
  "Use appropriate tools to measure length, weight and temperature",
  "Create, read, and interpret simple graphs and charts",
  "Name common shapes",
  "Select strategies for successfully solving a problem",
  "Identify simple fractions like ¼, ½, and ⅓",
])}
${section("Science", [
  "Predict, observe, and record data",
  "Identify the water cycle",
  "Understand the importance of recycling",
  "Recognize that matter can change",
  "Use resources to gain and record information",
  "Identify how animals and plants depend on each other",
  "Appreciate the diversity of life on earth",
  "Recognize some plants and animals can only survive in certain locations",
  "Practice good health choices",
  "Identify good safety rules",
  "Learn about personal safety through the “Talking About Touching” program",
])}
${section("Social Studies", [
  "Identify how people work together to solve problems",
  "Discuss people and natural resources",
  "Learn about different cultures and traditions",
  "Identify land forms",
  "Study how goods are made from resources",
  "Recognize that communities have laws",
  "Practice map skills and cardinal directions",
  "Study our Earth and protect resources",
  "Describe how community services meet people’s needs",
  "Identify and explain the parts of a pictograph",
  "Study how taxes support community services",
  "Learn about patriotism and patriotic songs",
  "Learn about the United States flag",
])}
${section("Art", [
  "Art is taught regularly, as well as incorporated into daily activities",
  "Learn to use a variety of materials and techniques",
])}
${ENRICHMENT}`,

  third: `${quote("My faith is woven into all areas of my teaching and influences the way I love and value each student as a child of God. I rely on the Holy Spirit to guide my teaching and help me model patience, compassion, respect, and integrity for my students. Teaching children about God’s goodness and praying with them fills my heart with joy every day!")}
${section("Religion", [
  "In-depth study of the Holy Trinity",
  "Further knowledge of the sacraments and the symbols which represent them",
  "Recognize the structure of the church and the role of the leaders",
  "Explore the meaning of the term catholic",
  "Identify our own gifts and how we help build the church",
  "Read and reflect on the miracles of Jesus",
])}
${section("Reading", [
  "Read from a variety of sources including poetry, nonfiction, realistic fiction, tall tales, biographies, and fiction",
  "Decode words and use context clues to construct meaning",
  "Identify main idea and supporting details",
  "Sequence story order and events",
  "Draw conclusions and make predictions",
  "Compare and contrast various stories",
  "Identify cause and effect",
  "Summarize various stories",
  "Use graphic organizers to help analyze information",
  "Recognize different literary genres",
])}
${section("Writing", [
  "Develop the mechanics and frequency of writing in a variety of projects",
  "Compose a well-developed paragraph using narrative, expository, persuasive, and descriptive essays",
  "Formulate questions and construct a basic research plan",
  "Practice cursive penmanship through handwriting practice and daily writing activities",
  "Use research skills to gather information from a variety of sources",
])}
${section("Communication", [
  "Follow verbal directions",
  "Listen to others for information",
  "Participate in small and large group discussions",
])}
${section("Mathematics", [
  "Addition, subtraction, multiplication, and division of whole numbers",
  "Comparison of whole numbers using symbols such as greater than, less than, and equal to",
  "Recognize commonly used fractions",
  "Write and recognize equivalent fractions",
  "Measurements using concrete materials for area, volume, and perimeter",
  "Identification, description, and completion of geometric and numeric patterns",
  "Utilize problem-solving strategies",
  "Solid and plane figures identified, constructed, and used in practical settings",
  "Comparison of geometric figures",
  "Probability and data analysis",
  "Use place value concepts to solve problems involving whole numbers",
])}
${section("Science", [
  "Collect, read, and store data",
  "Identify the stages and structure of plant cycles",
  "Identify adaptations animals and plants have made to survive",
  "Introduction to astronomy",
  "Recognize our place in the universe",
  "Explore how energy causes change",
  "Learn how environmental systems require balance",
  "Discuss careers in science",
])}
${section("Social Studies", [
  "Learn about the various roles of citizens (past and current)",
  "Develop map skills to identify physical characteristics that represent environments",
  "Study world geography as it relates to society",
  "Understand the importance of rules and laws as they relate to self and community, especially in the area of safety",
  "Explore the role of ancestors as it relates to heritage",
  "Gain an awareness of cultural similarities and differences in the United States",
])}
${section("Art", [
  "Interpret artistic procedures to create artwork with detail and correct proportion",
  "Engage in cross-curricular projects",
  "Use elements and principles (shape, color, size, space, etc.) to create an illusion of depth",
  "Learn appropriate vocabulary to describe visual perceptions of art (e.g. foreground, background, center of interest, abstract, and realistic)",
  "Create artwork in the style of another time and/or culture",
])}
${ENRICHMENT}`,

  fourth: `${quote("My faith influences my teaching in every aspect. There is not a class that I teach that my faith is not present. Our Heavenly Father is talked about all through the day in so many ways. God is ever present in me in all that I do. I feel his wisdom and strength every day as I teach these beautiful children that he has put in my classroom. What a beautiful blessing I have to share my faith every day in all I do.")}
${section("Religion", [
  "Study the Ten Commandments",
  "Review the 7 Sacraments especially Baptism, Confirmation, and Reconciliation",
  "Prepare and participate in liturgies",
  "Locate and memorize Bible verses",
  "Discuss the lives of saints",
  "Identify the Seven Gifts of the Holy Spirit",
  "Study the Corporal and Spiritual Works of Mercy",
])}
${section("Reading", [
  "Identify setting, plot, theme, author’s purpose and text structure",
  "Look for cause, effect, fact, and opinion",
  "Show comprehension by identifying context clues, paraphrasing, and summarizing",
  "Use main idea and supporting details to draw conclusions, make judgments, and generalizations",
  "Identify various genres",
  "Begin research process with outlining and note taking",
  "Enhance skills of sequencing, comparing and contrasting, visualizing, and character identification",
  "Identify parts of a book",
  "Reinforce vocabulary building, dictionary skills, and reading diagrams and graphic sources",
])}
${section("Writing", [
  "Write paragraphs with opening, closing and supporting sentences",
  "Write various friendly and formal letters",
  "Explore different styles and modes of writing",
  "Compose poetry in diverse styles",
  "Improve grammar usage and mechanics",
  "Study parts of speech: nouns, pronouns, adjectives, verbs, and adverbs",
  "Diagram sentences",
  "Continue working with spelling patterns",
  "Use proper spelling for frequently spelled words",
  "Practice legible cursive handwriting",
])}
${section("Communication", [
  "Give oral reports and speeches",
  "Practice speaking clearly and with feeling",
  "Use eye contact",
  "Practice active listening",
])}
${section("Mathematics", [
  "Read, write and order numbers through the millions",
  "Add and subtract greater numbers with carrying and borrowing",
  "Tell time to the minute and figure elapsed time",
  "Multiply greater numbers by two digit numbers",
  "Divide by two digit numbers with and without remainders",
  "Use appropriate metric and customary units of measurement",
  "Demonstrate understanding of various graphing techniques",
  "Identify geometric figures, space and plane figures",
  "Gain understanding of fractions, probability and decimals",
  "Select strategies for solving story problems",
])}
${section("Science", [
  "Predict, observe and record data",
  "Discover how moving objects interact",
  "Explore how living things stay alive",
  "Gain understanding of how the nervous system functions",
  "Incorporate Steps to Respect, a bullying prevention unit, into our daily lives",
  "Identify healthy habits and practices",
  "Identify safety rules for various activities and emergencies",
])}
${section("Social Studies", [
  "Study Oregon’s geography and regions",
  "Study Oregon’s settlers and early history",
  "Travel the Oregon Trail",
  "Explore Oregon today—work, life, and government",
])}
${section("Art", [
  "Increase awareness and sensitivity to elements of design: line, color, texture, form, space, shape, and value",
  "Participate in art production: painting, drawing, printmaking, sculpturing, building, and constructing",
  "Become aware of the principles of design: unity, emphasis, balance, variety, pattern, rhythm, proportion and harmony",
  "Observe and interpret visual characteristics",
  "Understand and value art contributions in a variety of different historical and cultural contexts",
  "Enter various art contests",
])}
${ENRICHMENT}`,

  fifth: `${quote("I believe that each student has abilities and purposes that no one else can contribute. Helping students reach their full potential and finding God in each individual is so rewarding. My faith is my focus and my foundation that we all desire God's love. When we give examples of care, dedication, and respect, we manifest God's love. The more we live the greatest commandment, the more the reign of God is present in our lives and in our world.")}
${section("Religion", [
  "Study of the New Testament, sacraments, liturgy, prayers, and service",
  "Learn that the sacraments are God’s gifts of life",
  "Examine the Sacraments of Initiation: Baptism and Confirmation",
  "Study the Eucharist and Mass",
  "Examine the Sacraments of Healing: Reconciliation and Anointing of the Sick",
  "Discuss the Sacraments of Service: Holy Orders and Matrimony",
])}
${section("Language Arts", [
  "Writing: introduction of the 5 paragraph essay; introduce the topic sentence with supporting details along with summarization skills",
  "Spelling: practice of grade level words, vocabulary, and decoding skills",
  "Grammar: identify different parts of speech and usage; introduction to prepositions, conjunctions, and interjections to support sentence structure",
  "Reading: analyze literary concepts such as characters, plot, drawing conclusions, and cause/effect; understand author’s purpose; read and comprehend from a variety of fiction and nonfiction stories",
])}
${section("Mathematics", [
  "Order, model, and compare common whole numbers, fractions, decimals and percentages",
  "Add, subtract, multiply, and divide whole numbers, decimals, fractions and percents",
  "Determine the order of operations for multiple step calculations involving addition, subtraction, multiplication, and division",
  "Measure length, weight, perimeter, area, and volume with accuracy using the appropriate tools",
  "Define, draw, name, and classify angles, triangles, and line segments using measurement tools",
  "Represent and analyze patterns and functions using words, tables, graphs or simple algebraic expressions",
])}
${section("Science", [
  "Use the scientific method to explore, experiment, and inquire about the natural world",
  "Investigate plants, invertebrates, vertebrates, and communities",
  "Discover the building blocks of matter and sources of energy",
  "Discover the Earth and universe including changes in weather",
])}
${section("Health", [
  "Steps to Respect: an anti-bullying program",
  "A focus on healthy choices such as good nutrition, exercise, and avoiding drugs, alcohol, and tobacco",
  "Study transport systems of the body",
])}
${section("Art", [
  "Taught in art class as well as integrated throughout all subject areas",
  "Development of art principles such as line, color, texture, form etc. through the use of different media (watercolor, paint, collage, mosaics, sketches, and sculpture)",
])}
${section("Social Studies", [
  "Identify the 50 states of the United States and its major landforms",
  "Discover biographical information of important figures in United States’ history",
  "Identify the 5 themes of geography and an in-depth look at world cultures, climates, and vegetation",
])}
${BLENDED_56}`,

  sixth: `<p>Sixth grade homeroom and middle school math with Mrs. Annie Hatton. Outdoor School is a beloved sixth-grade tradition.</p>
${section("Language Arts", [
  "Writing: continued practice of the 5 paragraph essay; strengthening the topic sentence with supportive details; introduction to how to write a persuasive letter",
  "Spelling: practice grade level words, vocabulary, and decoding skills",
  "Grammar: distinguish between the different parts of speech and usage; in-depth analysis of prepositions, conjunctions and interjections to support strong sentence structure",
  "Reading: concentration in the 5 critical areas of phonemic awareness, phonics, fluency, vocabulary, and text comprehension; read from a variety of fiction and non-fiction sources",
])}
${section("Mathematics", [
  "Order, model and compare positive rational numbers",
  "Add, subtract, multiply, and divide percents, decimals, mixed numbers, and fractions with like and unlike denominators",
  "Represent and evaluate algebraic expressions involving two variables",
  "Model and solve problems using representations such as graphs, tables, and equations",
  "Determine and use formulas for finding perimeter and area of rectangles, triangles, circles and other polygons",
  "Convert from one unit of measurement to another unit within the same system",
])}
${section("Science", [
  "Use the scientific method to explore, experiment, and inquire about the natural world",
  "Investigate plant growth, animal adaptations, and climate",
  "Investigate matter, atoms, light, sound, and electricity",
  "Discover changes in the Earth’s crust and resources, and explore space",
])}
${section("Health", [
  "Steps to Respect: an anti-bullying program",
  "A focus on healthy choices such as good nutrition, exercise, and avoiding drugs, alcohol, and tobacco",
  "Study of control systems of the body as well as growth and development",
])}
${section("Social Studies", [
  "Distinguish between the 5 themes of geography",
  "Distinguish between different landforms and causes for natural disasters",
  "Describe different bodies of water, climates, and vegetations throughout the world",
  "Examine different cultures and ethnic groups throughout the world",
  "Describe physical features, climates, and economic activities of the United States",
])}
${section("Art", [
  "Taught in art class as well as integrated throughout all subject areas",
  "Development of art principles such as line, color, texture, form etc. through the use of different media (watercolor, paint, collage, mosaics, sketches, and sculpture)",
])}
${section("Religion", [
  "Study of the Old Testament, liturgy, prayers, and service",
  "Learn about Abraham and Sarah, Isaac, Jacob, Noah, Joseph, and the Covenant with God",
  "Discuss how God frees the Hebrews from slavery",
  "Study how the Israelites turn away from God and are forced to leave their homeland",
  "Discuss how Jesus is the fulfillment of God’s promise of a Messiah",
  "Relate the Old Testament stories to our lives",
])}
${BLENDED_56}`,

  seventh: `${quote("As a product of Catholic education for elementary, middle school, high school, and college, I know a faith-centered education is central to knowing yourself and your faith better. I believe teaching the mind, body, and spirit is essential to a well-rounded approach to learning, both now and into the future.")}
${section("Language Arts", [
  "Writing: mastery of the 5 paragraph essay; introduction of writing to different types of audiences and purposes",
  "Spelling: recognize high level words and meanings",
  "Grammar: include correct English usage, subject-verb agreement, parts of speech, and verb tenses; write in complete sentences using clauses and compound and complex sentences",
  "Reading: age-appropriate novels of different genres; relating personal experiences and comprehension strategies to better understand reading materials; using age-appropriate vocabulary strategies",
])}
${section("Mathematics", [
  "Focus on Pre-Algebra concepts",
  "Read, write, represent, order and compare decimals and convert between percent, fractions, and decimals",
  "Read, write, represent, order, and compare integers and give examples of their use",
  "Apply order of operations including exponents, to simplify calculations and evaluate expressions",
  "Represent and interpret data using frequency distribution tables, box-and-whisker plots, stem-and-leaf plots, and single and multiple line graphs",
  "Algebraically represent situations and solve problems",
  "Recognize and work with positive and negative numbers, rational and irrational numbers, real numbers, and absolute value",
  "Sort, identify, describe and compare all types of polygons, prisms, pyramids, and cylinders",
])}
${section("Science", [
  "Focus on experimentation using the scientific method",
  "Describe interactions among plants, animals, viruses and other living organisms",
  "Investigate energy, work, and machines",
  "Discover the Earth’s elements, minerals, rocks, ocean floor, and resources",
])}
${section("Health", [
  "Focus on the effect of nutrition, exercise, drugs, and alcohol on our body",
  "Study body support and movement",
  "Understand the digestive, circulatory, and respiratory systems",
  "Understand the organs that regulate our body and growth and development",
])}
${section("Social Studies", [
  "Study of important people and places in world history",
  "In-depth look at ancient cultures such as the early Mesopotamia civilizations, the Romans, and Greeks",
  "A detailed look at the rise and fall of pivotal people, empires and nations in the Early Ages, Middle Ages, Renaissance, Reformation, and Age of Exploration",
])}
${section("Art", [
  "Taught in art class as well as integrated throughout all subject areas",
  "Art History",
  "Emphasis on value of colors and shapes",
])}
${section("Religion", [
  "Introduce the Mystery of the Incarnation including the New Testament and the birth and resurrection of Jesus Christ",
  "Discuss the meaning of the kingdom along with Jesus’ preaching and the Gospels",
  "Introduce the Christian life and how we can be more Christ like",
  "Discuss the Paschal Mystery",
  "Discuss how to spread the good news as members of the Church just as Paul and the apostles did",
])}
${BLENDED_78}`,

  eighth: `${quote("My Catholic faith definitely influences who I am as a teacher. I look at each student as a miracle of God's creation. My joy in teaching comes when I can share the wonder and awe of all of His creation with them; whether we are studying language arts, ancient cultures, or the physical world. The greatest blessing working at Visitation, though, is that being at a Catholic school allows us the opportunity to share and grow in our journey of faith side by side, humbly trying our best to follow in the footsteps of Jesus.")}
<p>Mrs. Carol Funk teaches 8th grade math. Eighth graders look forward to May crowning and the graduation retreat.</p>
${section("Language Arts", [
  "Writing: introduce research writing techniques that include citations and paraphrasing; concentration on transitional sentences and paragraphs that allow the reader to move along a writing piece more easily",
  "Spelling: correctly spell and associate word meanings on grade level words; techniques to limit misspelling more difficult words",
  "Grammar: intense accuracy of subject-verb agreement using nouns and pronouns; appropriate and correct uses of the verb tenses",
  "Reading: compare and contrast several types of novels to different pieces of writing; analyze how and why authors organize their writings in certain ways",
])}
${section("Mathematics", [
  "Focus on Algebraic concepts",
  "Consistently and accurately add, subtract, multiply, and divide rational numbers using mental arithmetic, paper and pencil, and calculators",
  "Estimate and find square roots of whole numbers less than 100 and cube roots of whole numbers less than 1000 between two whole numbers",
  "Collect and display data as lists, tables, and plots using appropriate technology",
  "Evaluate algebraic expressions and formulas, including expressions involving exponents and parentheses, by substituting rational numbers",
  "Understand, graph, and recognize linear functions, including slope and y-intercept",
  "Measure perimeter, length, weight, area, time, temperature, volume, and distance",
  "Use the Pythagorean Theorem",
])}
${section("Science", [
  "Focus on experimentation using the scientific method",
  "Understand electricity, magnetism, and electromagnetic waves",
  "Study atoms, molecules, and the periodic table",
  "Investigate changes in our weather, ocean, and living things",
  "Investigate changes in our Earth and solar system over time",
])}
${section("Health", [
  "Focus on the effect of nutrition, exercise, drugs, and alcohol on our body",
  "Study of environmental hazards and how they affect our body",
  "Study of health issues such as asthma and how they have changed with time",
])}
${section("Social Studies", [
  "Study of important people and places in U.S. History",
  "In-depth look at early U.S. history including the Revolution and the Constitution",
  "Concentration on the frontier, Civil War and Reconstruction, rise of an industrial nation, and 20th century wars and culture",
])}
${section("Art", [
  "Taught in art class as well as integrated throughout all subject areas",
  "Concentration on creative art performance and expression",
])}
${section("Religion", [
  "Introduce the Marks of the Church surrounded by the Lord’s Supper and Gospel message",
  "A look into the growth of Christianity",
  "How to use our faith through media and current events to proclaim our Catholic faith",
  "Discuss the history of reason, rebellion, and reform in the Catholic Church",
])}
${BLENDED_78}`,
};

export const SPECIALIST_COPY = {
  spanish: `${quote("I love to live my faith. I believe that applying it within my family has helped me to take it to the next level which is teaching. Growing up as a Catholic helped me learn and influence the ones around me. I am committed to create a learning environment that is spiritual, emotional and psychological for all my students.")}
<h3>¿Por qué aprender Español?</h3>
<p>Learning a foreign language opens the mind and expands horizons. The students will not only learn new words, but an entirely new way of expressing themselves. Students will learn traditions and customs from various cultures and hopefully realize along the way that those persons from other cultures and who speak different languages are not so very different after all.</p>
<h3>Objetivos</h3>
<p>Each class will expose the students to enriching aspects of the Spanish language and diverse Spanish-speaking cultures. We aim to improve the students’ listening and reading comprehension, and oral skills while expanding cultural awareness through various methods including songs, games, rhymes, study, and individual and group creations. We want the students to walk away with not only having acquired new vocabulary and new cultural facts, but also with a new appreciation and love for Spanish.</p>
${section("Grades K–2", [
  "Students will learn vocabulary used in daily life such as food, body parts, family, nature and animals",
  "Students will learn short, commonly used phrases such as greetings, and common, simple questions and answers",
  "Students will learn short songs and rhymes and be exposed to native art",
  "Students will learn the alphabet in Spanish and be able to recognize some short words",
  "We will learn about and celebrate holidays such as Christmas, various Independence Days, Day of the Dead and Cinco de Mayo",
])}
${section("Grades 3–6", [
  "Students will be able to express ideas more completely recalling vocabulary and sentence structure",
  "Students will learn present-tense verb conjugations",
  "Students will be able to read short, simple paragraphs in Spanish",
  "Younger students will compose short skits, and older students will present an oral and written report on a chosen Spanish-speaking country",
  "We will learn about and celebrate holidays such as Christmas, various Independence Days, Day of the Dead and Cinco de Mayo",
])}
${section("Grades 7–8", [
  "Students will be able to speak and write with more confidence and fluency",
  "Students will practice their skills through more complex exercises and dialogues",
  "Students will reach a higher level of listening and reading comprehension",
  "Students will learn past as well as present-tense verb conjugations and learn pronoun usage",
  "Students will present an oral and written report on a chosen Spanish-speaking country",
  "We will learn about and celebrate holidays such as Christmas, various Independence Days, Day of the Dead and Cinco de Mayo",
])}`,

  technology: `<p>At Visitation Catholic School we are committed to providing a strong foundation of computer skills by following the Archdiocese of Portland’s Technology plan. Students learn internet safety from the program “Faux Paw the Techno Cat” (part of the McGruff Crime dog series). Students in grades K–8th have a 30-minute media class every week. Additional computer time is available.</p>
${section("Kindergarten", [
  "Students will learn the proper care of a computer, including proper shut down procedure",
  "Students will begin to recognize the different parts of the computer such as the keyboard, monitor and mouse",
  "Students will learn to use function keys, such as ‘enter’",
  "Students will learn to use paint tools using the program “Tux Paint”",
])}
${section("Grades 1–2", [
  "Students will learn keyboarding skills using the software “Type to Learn”",
  "Students will create a simple document that includes text and pictures using Microsoft Word",
  "Students will learn about internet safety",
  "Students will visit curriculum based websites such as Starfall and Blest are We",
  "Students will learn that respecting the property of others also includes others’ work",
])}
${section("Grades 3–4", [
  "Students will use the software “Type to Learn” to further their keyboarding skills",
  "Students will learn to cut, copy and paste using Microsoft Word",
  "Students will save and retrieve files",
  "Students will learn to safely search the Internet",
  "Students will identify computer hardware",
  "Students will create a multimedia presentation using Microsoft PowerPoint",
])}
${section("Grades 5–6", [
  "Students will continue building their keyboarding skills using “Type to Learn”",
  "Students will learn to create a graphic image and edit it",
  "Students will use Microsoft PowerPoint to make presentations for class projects",
  "Students will review Internet safety and learn net etiquette",
  "Students will be able to identify computer hardware and its use",
])}
${section("Grades 7–8", [
  "Students will continue building their keyboarding skills using “Type to Learn”",
  "Students will use a variety of search strategies, such as Boolean",
  "Students will be able to evaluate a website for its reliability, authority and tell if the information is factual or relevant",
  "Students will be able to create and use a spreadsheet",
  "Students will be able to create a citation for bibliography",
  "Students will further develop their knowledge of Microsoft PowerPoint",
])}`,

  library: `<p>Visitation's Library Program promotes the fun and excitement of reading through the activities that tie into the books that we read. We celebrate Dr. Seuss’ birthday each year. We participate in the Young Readers Choice Award &amp; Beverly Cleary Awards and have a mock Newbery and Caldecott Election.</p>
<p>Visitation's Library Program guides the student in finding books that he/she finds interesting, and teaches students how to choose the right resource and effectively use it to gather the information they need.</p>
${section("Grades K–2", [
  "Listen to classics as well as new favorites",
  "Learn the difference between fiction and non-fiction",
  "Discuss how to choose a book that is a good “fit” for us",
])}
${section("Grades 3–4", [
  "Learn about the Dewey Decimal classifications and how the library is arranged",
  "Learn about the difference between genres",
  "Participate in different read aloud activities such as Readers Theatre and storytelling",
])}
${section("Grades 5–6", [
  "Learn how to use the different research resources in our library such as dictionaries, almanacs, atlases, thesauruses and encyclopedias",
])}
${section("Grades 7–8", [
  "Create research plans to assist in writing research papers",
  "Continue to actively use all the research resources in the library",
])}`,

  pe: `<p>Our Physical Education program promotes teamwork, sportsmanship, cooperation, and self accountability. It also helps students develop the skills and tools to help achieve a healthier and physically fit lifestyle.</p>
${section("Overall goals", [
  "Provide an opportunity to contribute to the overall development and well being of each student",
  "Relate to students the benefits of P.E.",
  "Provide students with the correct skills of sports and activities to use to pursue a life with physical fitness",
  "Let students discover the benefits of sports while providing a comfortable and safe environment",
])}
${section("Grades K–3", [
  "Locomotor skills: coordination is developed by walking, skipping, jumping, galloping, sliding, running and various other skill activities",
  "Ball skills: bouncing, kicking, throwing and catching are emphasized in fun cooperative games, relays and other activities",
  "Body skills: various rolls, poses, and simple tumbling activities will be introduced and practiced",
  "Balance: various exhilarating balance activities planned",
])}
${section("Grade 4", [
  "Sports skills: soccer, football, basketball, baseball, frisbee, badminton, volleyball, floor hockey, and more",
  "The beginning of fitness fundamentals: students practice warm-ups, stretching, flexibility, endurance, sit-ups, pushups and aerobic activities",
])}
${section("Grades 5–8", [
  "Advanced sports skills: soccer, football, basketball, baseball, frisbee, badminton, volleyball, floor hockey, and more",
  "Fitness: target heart rate, cardiovascular fitness, and muscular fitness",
])}<p>The campus gym and baseball field are used for PE, recess, and after-school sports.</p>`,
};
