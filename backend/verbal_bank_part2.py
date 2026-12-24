"""
Verified Verbal Ability Question Bank — Part 2:
- Reading Comprehension: 20 shared passages + 96 linked questions (existing 4 -> 100 total)
- Sentence Arrangement and Completion: 6 shared Cloze passages + 96 questions
  across Cloze Test, Para Jumbles, Sentence Rearrangement, Sentence Completion,
  Sentence Improvement, and Paragraph Completion (existing 4 -> 100 total).
Total new in Part 2 = 192 questions + 26 shared `questionGroups`.
"""

from __future__ import annotations

from typing import Any, Dict, List, Tuple
from verbal_bank_part1 import _mk_id, _q

# (slug, domain, title, passage_text, list_of_(subtopic, diff, stem, options, ans, exp))
RC_PASSAGE_SPECS: List[Tuple[str, str, str, str, List[Tuple[str, str, str, List[str], str, str]]]] = [
    (
        "rc_semiconductors",
        "Technology",
        "Packaging Advances Beyond Transistor Shrinking",
        (
            "For decades, microprocessor designers relied primarily on shrinking transistor dimensions to double chip density roughly every two years. "
            "As atomic-scale leakage and multi-billion-dollar lithography tools have slowed traditional node scaling, leading foundries increasingly turn to "
            "heterogeneous chiplet packaging. Rather than fabricating one enormous monolithic die where a single dust speck ruins the entire wafer, engineers "
            "split compute cores, cache memory, and input-output controllers into smaller specialized chiplets connected over ultra-dense silicon interposers.\n\n"
            "This modular approach raises manufacturing yields dramatically and lets specialized subsystems combine mature, cost-effective analog nodes with "
            "cutting-edge logic tiles. However, chiplet architectures demand disciplined thermal budgeting and tighter cross-vendor interface standards "
            "to keep inter-die signal latency negligible during peak parallel workloads."
        ),
        [
            ("Main Idea Identification", "Medium", "What is the primary focus of the passage?", ["How modular chiplet packaging compensates for slowing traditional transistor shrinking", "Why software engineers avoid writing parallel workloads", "How dust particles improve silicon purity", "Why memory chips no longer require cooling"], "How modular chiplet packaging compensates for slowing traditional transistor shrinking", "The passage explains the shift from monolithic scaling toward modular chiplet packaging."),
            ("Factual Comprehension", "Easy", "Why does splitting a large die into smaller chiplets improve manufacturing yield?", ["A single defect only affects one small tile rather than ruining one giant monolithic chip.", "Chiplets use plastic instead of silicon.", "Interposers eliminate all power usage completely.", "Foundries omit testing on analog nodes."], "A single defect only affects one small tile rather than ruining one giant monolithic chip.", "Explicitly contrasted in sentence three of paragraph one."),
            ("Inference-Based Questions", "Medium", "What can be inferred about combining different fabrication nodes in one package?", ["Companies can save cost by keeping less-sensitive analog/I/O circuits on mature nodes.", "All chiplets must run at zero voltage.", "Every subsystem needs the newest node regardless of cost.", "Chiplet interconnects operate slower than external Wi-Fi."], "Companies can save cost by keeping less-sensitive analog/I/O circuits on mature nodes.", "Paragraph two notes combining mature cost-effective nodes with cutting-edge logic tiles."),
            ("Vocabulary in Context", "Easy", "In the first paragraph, 'monolithic' most closely means:", ["Built as a single massive undivided piece", "Operated exclusively via optical cables", "Designed for consumer phones only", "Recycled from legacy servers"], "Built as a single massive undivided piece", "'Monolithic die' contrasts directly with split smaller chiplets."),
            ("Statement-Based Comprehension", "Hard", "Which challenge must chiplet architectures actively manage according to paragraph two?", ["Thermal budgeting and inter-die interface standardization", "Eliminating cache memory completely", "Preventing engineers from using high-density interposers", "Doubling lithography ticket prices quarterly"], "Thermal budgeting and inter-die interface standardization", "Explicitly stated as active requirements in the closing sentence."),
        ],
    ),
    (
        "rc_urban_heat",
        "Environment",
        "Mitigating Urban Heat Islands with Reflective Canopy Design",
        (
            "Dense metropolitan districts routinely record evening temperatures four to seven degrees Celsius warmer than neighboring rural farmland, "
            "a phenomenon known as the urban heat island effect. Dark asphalt avenues and heat-retaining concrete facades absorb intense solar radiation "
            "throughout the afternoon and release it slowly overnight, straining municipal electricity grids with heavy air-conditioning demand.\n\n"
            "Urban planners testing cool-city interventions found that combining high-albedo reflective roof coatings with continuous tree-lined street "
            "corridors lowers pedestrian-level heat noticeably faster than single isolated parks. Tree canopies block direct pavement heating while releasing "
            "moisture via evapotranspiration, whereas reflective coatings bounce shortwave sunlight back into the atmosphere before thermal mass accumulates."
        ),
        [
            ("Main Idea Identification", "Easy", "Why do dense cities stay warmer overnight than nearby farmland?", ["Asphalt and concrete absorb daytime solar heat and release it slowly at night.", "Rural farms operate giant cooling towers.", "City traffic stops at sunrise.", "Glass windows generate geothermal energy."], "Asphalt and concrete absorb daytime solar heat and release it slowly at night.", "Stated in paragraph one."),
            ("Factual Comprehension", "Easy", "Which dual intervention outperformed isolated parks in city trials?", ["Pairing reflective roof coatings with continuous tree-lined corridors", "Replacing trees with black asphalt", "Shutting municipal power grids at noon", "Building taller concrete walls"], "Pairing reflective roof coatings with continuous tree-lined corridors", "Directly cited in paragraph two."),
            ("Vocabulary in Context", "Medium", "What does 'high-albedo' refer to in this passage?", ["Having high reflectivity toward incoming solar radiation", "Having extreme weight per square meter", "Generating chemical fertilizer", "Absorbing infrared emissions deeply"], "Having high reflectivity toward incoming solar radiation", "Explained immediately via 'bounce shortwave sunlight back'."),
            ("Author's Tone", "Medium", "The author's tone is best characterized as:", ["Explanatory and evidence-grounded", "Alarmist and fatalistic", "Humorous and casual", "Indifferent to climate impacts"], "Explanatory and evidence-grounded", "Presents physical mechanisms and empirical city trial findings neutrally."),
            ("Inference-Based Questions", "Hard", "What indirect grid benefit follows from cutting daytime pavement heat storage?", ["Lower nighttime cooling demand eases strain on municipal electricity networks.", "Grid transformers absorb more sunlight.", "Farmers stop harvesting summer crops.", "Evapotranspiration raises indoor air-conditioner bills."], "Lower nighttime cooling demand eases strain on municipal electricity networks.", "Connects paragraph one's grid strain cause with paragraph two's heat reduction."),
        ],
    ),
    (
        "rc_microbiome",
        "Science",
        "Soil Microbiomes and Precision Regenerative Agriculture",
        (
            "Conventional high-yield agriculture transformed global grain harvests through synthetic nitrogen fertilizers, yet decades of heavy chemical "
            "application often depleted beneficial soil fungal and bacterial networks. Agronomists now study root-zone microbiomes as living metabolic "
            "partners: nitrogen-fixing bacteria convert atmospheric gas into bioavailable ammonium, while mycorrhizal fungi extend microscopic filaments that "
            "trade phosphorus and drought resilience for plant sugars.\n\n"
            "Rather than abandoning modern yield targets abruptly, precision biological farming combines targeted organic amendments with soil DNA "
            "diagnostics so farmers apply inputs selectively where microbial diversity lags. Early multi-season trials show maintained harvests alongside "
            "sharply reduced fertilizer runoff into downstream watersheds."
        ),
        [
            ("Main Idea Identification", "Medium", "Which statement best summarizes the passage?", ["Targeted microbial diagnostics let farms preserve high yields while reducing synthetic fertilizer runoff.", "Synthetic nitrogen never helped global grain production.", "Fungi consume crop harvests entirely.", "DNA diagnostics replace sunlight in agriculture."], "Targeted microbial diagnostics let farms preserve high yields while reducing synthetic fertilizer runoff.", "Captures both ecological mechanism and practical outcome."),
            ("Factual Comprehension", "Easy", "What nutrient trade occurs between plants and mycorrhizal fungi?", ["Fungi supply phosphorus and water resilience in exchange for plant sugars.", "Plants give fungi synthetic nitrate fertilizer.", "Bacteria remove all carbon from topsoil.", "Fungi block root growth."], "Fungi supply phosphorus and water resilience in exchange for plant sugars.", "Explicitly stated in paragraph one."),
            ("Inference-Based Questions", "Medium", "Why might farmers prefer precision biological methods over abrupt fertilizer elimination?", ["Abruptly dropping nutrients without restoring soil microbes could risk sudden yield drops.", "Farmers dislike clean watersheds.", "Soil DNA never changes.", "Nitrogen gas cannot enter the atmosphere."], "Abruptly dropping nutrients without restoring soil microbes could risk sudden yield drops.", "Paragraph two explicitly notes not abandoning yield targets abruptly."),
            ("Vocabulary in Context", "Medium", "In paragraph two, 'amendments' most nearly means:", ["Restorative substances added to improve soil health", "Legal revisions to constitutional laws", "Mechanical tractors", "Weather forecasts"], "Restorative substances added to improve soil health", "Refers to targeted organic soil additives."),
            ("Conclusion-Based Questions", "Hard", "What downstream environmental advantage emerges from multi-season trials?", ["Substantially reduced chemical fertilizer runoff into waterways", "Doubled industrial coal use", "Complete elimination of rainfall", "Conversion of cities into forests"], "Substantially reduced chemical fertilizer runoff into waterways", "Mentioned in final sentence."),
        ],
    ),
    (
        "rc_supply_chains",
        "Business",
        "Balancing Efficiency and Resilience in Global Supply Networks",
        (
            "For thirty years, multinational manufacturers chased ultra-lean just-in-time inventories, holding barely days of component buffer stock to maximize "
            "working capital returns. When single regional ports closed or specialized semiconductor fabs faced disruptions, fragile single-sourced lines "
            "halted assembly across continents within a week.\n\n"
            "Forward-looking operations executives now adopt a hybrid 'just-in-case' layer for mission-critical components: standard commodity parts remain "
            "lean, while strategic bottlenecks carry dual-region supplier qualifications and modest regional safety stock. Though holding extra buffer stock "
            "slightly raises short-term carrying expenses, avoided factory downtime preserves far greater annual operating margin."
        ),
        [
            ("Main Idea Identification", "Easy", "What strategic shift does the passage describe?", ["Moving from pure just-in-time fragility toward targeted dual-sourcing and buffer stock for critical parts", "Closing all international factories permanently", "Holding zero inventory for every product indefinitely", "Eliminating working capital measurements"], "Moving from pure just-in-time fragility toward targeted dual-sourcing and buffer stock for critical parts", "Captures the shift from ultra-lean to selective resilience."),
            ("Factual Comprehension", "Easy", "Why did pure just-in-time lines stall within a week during disruptions?", ["They maintained minimal buffer stock and depended on single regional sources.", "Ships traveled only once per decade.", "Factories refused digital purchase orders.", "Commodity metals grew too heavy."], "They maintained minimal buffer stock and depended on single regional sources.", "Paragraph one cites minimal buffer stock + single-sourced vulnerabilities."),
            ("Inference-Based Questions", "Medium", "Why do executives keep standard commodity parts lean instead of buffering everything?", ["Blanket buffering everywhere wastes working capital unnecessarily on low-risk items.", "Commodity parts never leave warehouses.", "Suppliers refuse cash for common bolts.", "Buffer stock vanishes overnight."], "Blanket buffering everywhere wastes working capital unnecessarily on low-risk items.", "Hybrid model restricts carrying costs strictly to mission-critical bottlenecks."),
            ("Vocabulary in Context", "Medium", "Here, 'carrying expenses' denotes:", ["Costs of storing and financing inventory held in warehouses", "Travel expenses for delivery drivers", "Executive airfare charges", "Marketing fees"], "Costs of storing and financing inventory held in warehouses", "Standard inventory finance usage."),
            ("Author's Tone", "Medium", "How does the author view modest strategic buffer stock?", ["As a worthwhile insurance trade-off that protects annual operating margin", "As catastrophic mismanagement", "As illegal under maritime treaties", "As obsolete due to printers"], "As a worthwhile insurance trade-off that protects annual operating margin", "Concludes that avoided downtime far outweighs slight carrying cost."),
        ],
    ),
    (
        "rc_edtech_mastery",
        "Education",
        "Spaced Retrieval Practice vs. Massed Cramming",
        (
            "Students preparing for competitive placement exams frequently devote marathon eight-hour Sunday sessions to re-reading highlighted notebooks, "
            "a habit cognitive scientists term massed cramming. While passive re-reading produces a deceptive sensation of fluency, recall typically collapses "
            "within days because the brain never practiced reconstructing solutions without visual cues.\n\n"
            "By contrast, spaced retrieval spreads shorter active problem sets across multiple non-consecutive days and obligates learners to answer "
            "first from memory before consulting explanations. Although retrieval feels more effortful in the moment, controlled classroom experiments "
            "demonstrate dramatically stronger long-term retention and sharper accuracy under timed exam conditions."
        ),
        [
            ("Main Idea Identification", "Easy", "Why does passive re-reading feel deceptively effective to cramming students?", ["Seeing familiar notes creates an illusion of mastery without testing active memory reconstruction.", "Highlighters erase difficult formulas.", "Sunday sessions forbid silence.", "Notes always omit explanations."], "Seeing familiar notes creates an illusion of mastery without testing active memory reconstruction.", "Explained directly in paragraph one."),
            ("Factual Comprehension", "Easy", "What distinguishes spaced retrieval from massed cramming?", ["Attempting problems from memory across separated days before checking answers", "Reading notes nonstop for eight straight hours", "Highlighting every sentence in neon colors", "Skipping explanations altogether"], "Attempting problems from memory across separated days before checking answers", "Directly described in paragraph two."),
            ("Inference-Based Questions", "Medium", "Why might students initially resist spaced retrieval?", ["Active mental recall feels harder during study than passive reading.", "Teachers charge fees per quiz.", "Short sessions violate campus rules.", "Explanations never match solutions."], "Active mental recall feels harder during study than passive reading.", "Paragraph two notes that retrieval feels more effortful in the moment."),
            ("Conclusion-Based Questions", "Medium", "What long-term exam outcome favors spaced retrieval in classroom studies?", ["Higher durable retention and accuracy during timed assessments", "Longer sleep deficits", "Larger handwritten notebooks", "Elimination of math problems"], "Higher durable retention and accuracy during timed assessments", "Final sentence summarizes experimental results."),
            ("Vocabulary in Context", "Hard", "In paragraph one, 'fluency' most nearly refers to:", ["Temporary ease of recognizing familiar text rather than true recall mastery", "Speaking three languages natively", "Typing 120 words per minute", "Writing cursive script cleanly"], "Temporary ease of recognizing familiar text rather than true recall mastery", "Refers to false ease produced during passive re-reading."),
        ],
    ),
    (
        "rc_behavioral_nudge",
        "Economics",
        "Default Architecture and Household Savings Behavior",
        (
            "Standard economic models assume individuals compute optimal lifetime retirement savings effortlessly, weighing compound interest against "
            "present consumption. Behavioral economists observed a starkly different pattern: when corporate retirement plans required new employees "
            "to submit opt-in enrollment forms manually, participation hovered below forty percent even when employers offered generous matching funds.\n\n"
            "When firms reversed the default so new hires were automatically enrolled at a modest savings rate with an unrestricted right to opt out, "
            "participation surged past eighty-five percent. Importantly, well-designed defaults preserve complete individual freedom of choice while eliminating "
            "procrastination friction for people who already wanted to save."
        ),
        [
            ("Main Idea Identification", "Easy", "What central behavioral insight does the passage illustrate?", ["Switching retirement enrollment from opt-in to opt-out sharply boosts participation while keeping choice free.", "Matching funds reduce retirement savings.", "Employees never check paychecks.", "Economists outlawed opt-out forms."], "Switching retirement enrollment from opt-in to opt-out sharply boosts participation while keeping choice free.", "Captures default enrollment effect + freedom preservation."),
            ("Factual Comprehension", "Easy", "What was employee participation rate when manual opt-in forms were required?", ["Below 40 percent", "Above 85 percent", "Exactly 100 percent", "Zero percent"], "Below 40 percent", "Directly stated in paragraph one."),
            ("Inference-Based Questions", "Medium", "Why did generous employer matching funds fail to maximize opt-in participation alone?", ["Paperwork friction and procrastination stalled employees who intended to enroll later.", "Employers taxed matching funds at 99%.", "Employees objected to receiving free money.", "Opt-in forms were illegal."], "Paperwork friction and procrastination stalled employees who intended to enroll later.", "Paragraph two points to procrastination friction."),
            ("Author's Tone", "Medium", "The author views automatic enrollment defaults as:", ["Constructive policy design that helps well-intentioned savers without coercion", "Authoritarian control over wages", "Irrelevant to economics", "Financially harmful to firms"], "Constructive policy design that helps well-intentioned savers without coercion", "Emphasizes preserving complete freedom while removing friction."),
            ("Vocabulary in Context", "Hard", "In this context, 'friction' means:", ["Minor procedural hurdles that discourage follow-through on intended actions", "Heat created by rubbing metal", "Angry disputes between managers", "Inflation on retail prices"], "Minor procedural hurdles that discourage follow-through on intended actions", "Refers to manual form submission barriers."),
        ],
    ),
    (
        "rc_workplace_async",
        "Workplace situations",
        "Structured Asynchronous Documentation in Distributed Teams",
        (
            "As engineering teams span Bengaluru, Berlin, and Toronto simultaneously, uncoordinated live video calls frequently trap members in "
            "back-to-back calendar fatigue with little deep work remaining. Progressive distributed firms counter meeting bloat by shifting routine "
            "status updates and architectural RFC proposals into structured written memos reviewed asynchronously.\n\n"
            "High-context asynchronous communication does not eliminate synchronous conversations entirely; instead, it reserves live voice time "
            "strictly for nuanced debate, emotional alignment, or rapid incident triage after participants have already read background tradeoffs offline."
        ),
        [
            ("Main Idea Identification", "Easy", "What practice helps distributed teams reduce calendar fatigue?", ["Moving routine updates and design proposals to structured written memos reviewed asynchronously", "Canceling all keyboards across offices", "Scheduling daily four-hour status calls across time zones", "Requiring every developer to relocate to one building"], "Moving routine updates and design proposals to structured written memos reviewed asynchronously", "Core solution in paragraph one."),
            ("Factual Comprehension", "Easy", "According to paragraph two, when are live meetings still preserved?", ["For nuanced debate, emotional alignment, and rapid incident triage", "Only for reading slide bullet points aloud", "Exclusively for payroll distribution", "Never under any circumstances"], "For nuanced debate, emotional alignment, and rapid incident triage", "Listed explicitly in paragraph two."),
            ("Inference-Based Questions", "Medium", "How does offline reading make live meetings shorter and sharper?", ["Attendees arrive familiar with background facts and focus immediately on unresolved decisions.", "Nobody reads memos before logging in.", "Video calls mute microphones permanently.", "Managers read RFCs out loud slowly."], "Attendees arrive familiar with background facts and focus immediately on unresolved decisions.", "Logical benefit of pre-reading background tradeoffs offline."),
            ("Vocabulary in Context", "Medium", "'Bloat' in 'meeting bloat' suggests:", ["Excessive, unproductive expansion consuming valuable work hours", "Hardware failure in laptops", "High air humidity in conference rooms", "Rapid promotion of engineers"], "Excessive, unproductive expansion consuming valuable work hours", "Standard workplace metaphor for overgrown meeting schedules."),
        ],
    ),
    (
        "rc_circular_textiles",
        "Environment",
        "Fiber-to-Fiber Recycling in Circular Fashion",
        (
            "Global apparel manufacturing discards tens of millions of tons of post-consumer garments annually, most of which enter landfills or low-value "
            "insulation shredding. Chemical depolymerization promises true fiber-to-fiber recycling: specialized solvents break blended polyester-cotton "
            "fabric back down into virgin-grade monomers capable of spinning fresh high-strength yarn repeatedly.\n\n"
            "Yet scaling closed-loop textiles hinges less on chemistry alone than on automated optical sorting. Because dyes, elastane threads, and metal "
            "zippers contaminate chemical reactors, municipal collection hubs must adopt near-infrared scanners that separate fabrics accurately by polymer composition."
        ),
        [
            ("Main Idea Identification", "Medium", "What currently limits large-scale fiber-to-fiber textile recycling most critically?", ["The need for accurate automated optical sorting to keep dyes and fasteners from contaminating reactors", "Lack of worn-out clothing globally", "Shortage of metal zippers", "Consumers refusing clean garments"], "The need for accurate automated optical sorting to keep dyes and fasteners from contaminating reactors", "Paragraph two highlights sorting as the key bottleneck."),
            ("Factual Comprehension", "Easy", "How does chemical depolymerization differ from mechanical insulation shredding?", ["It recovers virgin-grade monomers to spin fresh high-strength apparel yarn repeatedly.", "It burns textiles for electricity.", "It sews old zippers directly into bricks.", "It eliminates all polyester permanently."], "It recovers virgin-grade monomers to spin fresh high-strength apparel yarn repeatedly.", "Stated in paragraph one."),
            ("Vocabulary in Context", "Medium", "In paragraph two, 'closed-loop' describes a system that:", ["Feeds recovered materials continuously back into equivalent new garments", "Locks factory doors at 5 p.m.", "Ships trash across oceans one way", "Avoids near-infrared scanners"], "Feeds recovered materials continuously back into equivalent new garments", "Refers to true circular reuse."),
            ("Inference-Based Questions", "Hard", "Why are near-infrared scanners well suited for municipal sorting hubs?", ["They classify polymer composition rapidly without destructive manual inspection.", "They melt buttons inside trucks.", "They paint white dyes onto cotton.", "They replace spinning factories."], "They classify polymer composition rapidly without destructive manual inspection.", "Links optical scanning to polymer separation cleanly."),
            ("Statement-Based Comprehension", "Hard", "Which contaminants are explicitly identified as hazards for chemical reactors?", ["Dyes, elastane threads, and metal zippers", "Only cardboard shipping boxes", "Pure deionized water", "Fresh cotton monomers"], "Dyes, elastane threads, and metal zippers", "Explicitly enumerated in paragraph two."),
        ],
    ),
    (
        "rc_rural_broadband",
        "Society",
        "Last-Mile Connectivity and Rural Telemedicine Access",
        (
            "High-speed optical backbones already traverse thousands of kilometers between major metropolitan hubs, yet surrounding agricultural counties "
            "often remain marooned on unreliable 2G signals. Bridging this 'last-mile' gap through community Wi-Fi cooperatives and shared tower leases "
            "unlocks vital public services far beyond video streaming.\n\n"
            "When primary rural clinics connect reliably to urban hospital specialists via low-bandwidth tele-diagnostics, patients avoid exhausting multi-hour "
            "bus journeys for routine follow-ups, while local paramedics receive real-time electrocardiogram guidance during cardiac emergencies."
        ),
        [
            ("Main Idea Identification", "Easy", "What is the 'last-mile' gap mentioned in paragraph one?", ["The missing final connection between major intercity fiber trunks and nearby rural communities", "The final kilometer of an Olympic race", "Shortage of metropolitan skyscrapers", "Lack of video games in cities"], "The missing final connection between major intercity fiber trunks and nearby rural communities", "Contrasts optical backbones with unconnected rural counties."),
            ("Factual Comprehension", "Easy", "Which specific healthcare benefit is provided to local rural paramedics?", ["Real-time specialist guidance on electrocardiograms during emergencies", "Free surgical robots inside every ambulance", "Automated helicopter taxis", "Paperless billing receipts only"], "Real-time specialist guidance on electrocardiograms during emergencies", "Explicitly mentioned in final clause."),
            ("Inference-Based Questions", "Medium", "Why are shared tower leases effective for expanding rural networks?", ["Sharing infrastructure lowers per-provider deployment cost across sparse populations.", "Towers double as grain silos.", "Rural roads forbid electric poles.", "Optical cables work without towers."], "Sharing infrastructure lowers per-provider deployment cost across sparse populations.", "Infrastructure sharing eases last-mile unit economics."),
            ("Vocabulary in Context", "Medium", "'Marooned on' in paragraph one most closely suggests:", ["Isolated and stuck without modern broadband upgrades", "Sailing peacefully on islands", "Subsidized generously by tech firms", "Connected via dual fiber cables"], "Isolated and stuck without modern broadband upgrades", "Metaphor for isolation from high-speed connectivity."),
            ("Conclusion-Based Questions", "Medium", "How do tele-diagnostics benefit rural patients financially and physically?", ["By eliminating exhausting long bus trips for routine follow-up checks", "By closing all urban hospitals", "By charging triple consultation rates", "By banning local clinics"], "By eliminating exhausting long bus trips for routine follow-up checks", "Directly stated in paragraph two."),
        ],
    ),
    (
        "rc_grid_batteries",
        "Science",
        "Iron-Air Long-Duration Grid Storage",
        (
            "Lithium-ion batteries excel at four-hour evening grid balancing and high-density electric vehicle propulsion, but scaling lithium packs "
            "to cover multi-day wind lulls proves prohibitively expensive. Electrochemists have therefore revived reversible iron-air chemistry: "
            "systems that generate electricity through controlled rusting of abundant iron pellets and reverse the oxidation when excess renewable energy "
            "recharges the cell.\n\n"
            "Because iron, water, and air are non-flammable and widely distributed globally, iron-air banks deliver electricity over 100-hour horizons at "
            "a fraction of lithium capital costs, albeit at slower charge-discharge efficiency suited strictly for stationary utility substations."
        ),
        [
            ("Main Idea Identification", "Medium", "Why is iron-air storage positioned as complementary to rather than a replacement for lithium-ion?", ["Iron-air suits cheap multi-day stationary utility backup, while lithium leads fast mobile/short-hour duty.", "Iron-air powers smartphones cleanly.", "Lithium cannot store electricity at all.", "Iron melts at room temperature."], "Iron-air suits cheap multi-day stationary utility backup, while lithium leads fast mobile/short-hour duty.", "Highlights complementary time horizons and mobility differences."),
            ("Factual Comprehension", "Easy", "What basic chemical mechanism powers discharging in an iron-air battery?", ["Controlled oxidation (rusting) of iron pellets", "Splitting uranium isotopes", "Burning diesel fuel inside cells", "Compressing liquid nitrogen"], "Controlled oxidation (rusting) of iron pellets", "Directly stated in paragraph one."),
            ("Inference-Based Questions", "Hard", "Why would electric vehicle makers avoid adopting current iron-air batteries?", ["Lower efficiency and heavy stationary packaging make them unsuitable for mobile acceleration.", "Cars are banned near wind turbines.", "Iron catches fire spontaneously.", "Lithium costs less per 100-hour span."], "Lower efficiency and heavy stationary packaging make them unsuitable for mobile acceleration.", "Paragraph two notes suitability 'strictly for stationary utility substations'."),
            ("Vocabulary in Context", "Medium", "'Albeit' in paragraph two functions to introduce:", ["A tempering concession regarding slower charge-discharge efficiency", "A guarantee of zero cost", "A contradiction proving batteries fail", "An irrelevant tangent"], "A tempering concession regarding slower charge-discharge efficiency", "'Albeit' means 'although/even though'."),
        ],
    ),
    (
        "rc_central_banks",
        "Economics",
        "Real-Time Settlement Rails and Cross-Border Trade Costs",
        (
            "Small exporters shipping artisan components abroad routinely wait three to five business days for correspondent banking networks to settle "
            "invoices while losing up to four percent in opaque intermediary conversion spreads. Linking domestic instant-payment rails across partner "
            "central banks dramatically flattens those frictions by routing verified transactions directly between licensed clearing houses.\n\n"
            "Faster final settlement does more than trim transaction fees: predictable liquidity arrives days earlier, freeing small enterprises "
            "to pay component suppliers promptly without drawing high-interest short-term working capital lines."
        ),
        [
            ("Main Idea Identification", "Easy", "What core advantage do linked instant-payment rails provide to small exporters?", ["Lower conversion costs and faster cash arrival that reduces reliance on costly short-term credit", "Longer waiting windows for shipping containers", "Higher manual paperwork fees", "Elimination of exports altogether"], "Lower conversion costs and faster cash arrival that reduces reliance on costly short-term credit", "Summarizes fee reduction + working capital liquidity."),
            ("Factual Comprehension", "Easy", "How long do legacy correspondent networks typically take to settle small international invoices?", ["Three to five business days", "Thirty seconds", "Six months", "Zero days"], "Three to five business days", "Mentioned in opening line."),
            ("Vocabulary in Context", "Medium", "In paragraph one, 'opaque' describes spreads that are:", ["Hidden and unclear to exporters", "Glowing brightly", "100% illegal everywhere", "Fixed at zero percent"], "Hidden and unclear to exporters", "Contrasts with transparent fees."),
            ("Inference-Based Questions", "Hard", "How does earlier settlement indirectly improve exporter profit margins beyond fee savings?", ["By eliminating interest expenses on short-term bridging credit lines", "By doubling raw steel prices", "By blocking domestic instant rails", "By closing artisan workshops"], "By eliminating interest expenses on short-term bridging credit lines", "Explained cleanly in closing sentence."),
        ],
    ),
    (
        "rc_open_science",
        "Education",
        "Pre-Registration and Reproducibility in Empirical Research",
        (
            "Academic journals historically favored dramatic, statistically positive results while quietly shelving null findings inside lab drawers, "
            "a distortion known as publication bias. When teams repeatedly tweak analytical hypotheses after observing datasets, accidental noise can masquerade "
            "as a breakthrough that independent laboratories later fail to replicate.\n\n"
            "To restore scientific self-correction, major research consortia champion study pre-registration: locking primary hypotheses, sample sizes, and "
            "statistical thresholds on timestamped public registries prior to data collection. Reviewers still encourage exploratory follow-ups, provided "
            "reports label them transparently as post-hoc discoveries rather than pre-planned tests."
        ),
        [
            ("Main Idea Identification", "Medium", "How does study pre-registration combat publication distortion?", ["By committing primary hypotheses and thresholds publicly before seeing results", "By deleting all null findings permanently", "By banning exploratory follow-up checks altogether", "By locking journals behind high fees"], "By committing primary hypotheses and thresholds publicly before seeing results", "Explicitly detailed in paragraph two."),
            ("Factual Comprehension", "Easy", "What happens when exploratory discoveries are included in pre-registered papers?", ["They are permitted as long as they are clearly labeled as post-hoc findings.", "They trigger automatic legal expulsion.", "They replace sample sizes silently.", "They must hide timestamps."], "They are permitted as long as they are clearly labeled as post-hoc findings.", "Closing sentence states explicit transparency requirement."),
            ("Vocabulary in Context", "Medium", "'Null findings' refers to experimental results showing:", ["No statistically significant difference or predicted effect", "Corrupted laboratory equipment", "Plagiarized paragraphs", "Billion-dollar budgets"], "No statistically significant difference or predicted effect", "Standard empirical science terminology."),
            ("Author's Tone", "Medium", "How does the author regard pre-registration?", ["Endorsing it as a practical safeguard that preserves scientific rigor without stifling exploration", "Condemning it as bureaucracy", "Mocking independent labs", "Assuming noise never misleads researchers"], "Endorsing it as a practical safeguard that preserves scientific rigor without stifling exploration", "Balanced support highlighted cleanly."),
            ("Inference-Based Questions", "Hard", "Why might accidental noise appear dramatic when hypotheses are adjusted after data collection?", ["Testing dozens of retroactive patterns increases false positives masquerading as intentional discoveries.", "Independent labs manipulate clocks.", "Sample sizes become infinitely large.", "Null findings always pay royalties."], "Testing dozens of retroactive patterns increases false positives masquerading as intentional discoveries.", "Captures why post-hoc hypothesis tweaking inflates false positives."),
        ],
    ),
    (
        "rc_zero_trust",
        "Technology",
        "From Perimeter Castles to Zero-Trust Identity Verification",
        (
            "Traditional corporate networks resembled medieval castles: heavy firewalls guarded the outer moat while anything already inside the VPN "
            "was implicitly trusted. Once an attacker compromised a single employee laptop, lateral movement across unsegmented internal databases took minutes.\n\n"
            "Zero-trust security flips that premise: 'never trust, always verify.' Every API call—whether from an external mobile client or an adjacent internal "
            "microservice—must carry short-lived cryptographic credentials verified against explicit role and ownership policies before accessing records."
        ),
        [
            ("Main Idea Identification", "Easy", "What key vulnerability weakened traditional 'castle-and-moat' security?", ["Implicit trust inside the internal network enabled rapid lateral attacks after one breach.", "Firewalls blocked employee laptops too often.", "Microservices refused VPN passwords.", "External APIs ran faster than internal storage."], "Implicit trust inside the internal network enabled rapid lateral attacks after one breach.", "Explained in paragraph one."),
            ("Factual Comprehension", "Easy", "What requirement applies to internal microservices under zero-trust?", ["Every request must present short-lived verified credentials checked against role policies.", "Internal calls skip verification completely.", "Passwords stay valid forever.", "Only external users need tokens."], "Every request must present short-lived verified credentials checked against role policies.", "Paragraph two details universal request authentication."),
            ("Vocabulary in Context", "Medium", "In security context, 'lateral movement' means:", ["Moving sideways from one compromised machine to peer servers inside a network", "Shipping desktops by cargo freight", "Upgrading CSS Flexbox grids", "Walking between office buildings"], "Moving sideways from one compromised machine to peer servers inside a network", "Refers to post-breach horizontal expansion."),
            ("Inference-Based Questions", "Hard", "Why are short-lived tokens safer than static long-lived secrets in zero-trust architectures?", ["Limiting token lifespan shrinks the damage window if credentials are intercepted.", "Short-lived tokens consume zero bytes.", "Hackers cannot read JSON.", "VPNs replace firewalls automatically."], "Limiting token lifespan shrinks the damage window if credentials are intercepted.", "Explains practical security gain of ephemeral tokens."),
            ("Author's Tone", "Easy", "The castle metaphor in paragraph one serves to:", ["Illustrate intuitively why perimeter-only defense fails after internal compromise", "Promote medieval tourism", "Critique cryptography math", "Argue against databases"], "Illustrate intuitively why perimeter-only defense fails after internal compromise", "Pedagogical analogy clarifying network assumptions."),
        ],
    ),
    (
        "rc_microplastics",
        "Science",
        "Acoustic Microplastic Filtration in Municipal Water Plants",
        (
            "Microscopic polymer fibers shed during household laundry easily slip past coarse gravel screens at conventional wastewater plants and accumulate "
            "in coastal food webs. Replacing sand beds with ultra-fine membrane filters captures tiny debris, yet rapid clogging forces expensive high-pressure "
            "backwashing every few hours.\n\n"
            "Acoustic researchers demonstrated a promising contactless alternative: standing ultrasonic waves inside flow pipes gently push suspended microplastics "
            "toward narrow collector channels while allowing purified water to stream straight ahead unhindered. Because zero physical pores block the main conduit, "
            "energy consumption stays remarkably steady across continuous daily operation."
        ),
        [
            ("Main Idea Identification", "Medium", "What advantage do standing ultrasonic waves hold over ultra-fine physical membranes?", ["They separate suspended fibers continuously without physical pores clogging under high pressure.", "They dissolve plastic into drinking sugar.", "They replace gravel completely worldwide.", "They operate without water flowing."], "They separate suspended fibers continuously without physical pores clogging under high pressure.", "Contrasts contactless acoustic redirection against membrane fouling."),
            ("Factual Comprehension", "Easy", "Where do many household polymer fibers originate according to paragraph one?", ["Domestic laundry washing", "Solar panel roofs", "Gravel quarry trucks", "Coastal coral reefs"], "Domestic laundry washing", "Mentioned in sentence one."),
            ("Inference-Based Questions", "Hard", "Why is steady energy consumption important for municipal wastewater facilities?", ["Facilities process massive continuous daily flows, so frequent high-pressure backwashing spikes costs sharply.", "Ultrasonic waves only run in winter.", "Sand beds consume nuclear fuel.", "Water pipes lock overnight."], "Facilities process massive continuous daily flows, so frequent high-pressure backwashing spikes costs sharply.", "Connects municipal continuous operation to pump-energy savings."),
            ("Vocabulary in Context", "Medium", "'Contactless' in paragraph two indicates separation achieved:", ["Without physical filter meshes touching the water stream directly", "Without human managers", "Outside any building", "After freezing the liquid"], "Without physical filter meshes touching the water stream directly", "Waves steer particles without barrier contact."),
        ],
    ),
    (
        "rc_fintech_scoring",
        "Economics",
        "Cash-Flow Underwriting for Thin-File Small Businesses",
        (
            "Millions of neighborhood merchants with thriving daily digital payments fail traditional bank loan applications simply because they lack "
            "multi-year audited collateral or formal credit-bureau histories. Underwriting models relying strictly on static historical scores overlook viable "
            "micro-enterprises while over-relying on physical property deeds.\n\n"
            "Cash-flow underwriting analyzes real-time verified point-of-sale inflows, supplier invoice regularity, and utility bill timeliness with borrower consent. "
            "Early fintech pilots show default rates matching or beating traditional secured loans while slashing small-business approval turnaround from weeks to hours."
        ),
        [
            ("Main Idea Identification", "Easy", "Who benefits primarily from cash-flow underwriting?", ["Viable small merchants lacking formal property collateral or long credit histories", "Giant airlines with decades of bond ratings", "Banks refusing digital payments", "Auditors rejecting utility bills"], "Viable small merchants lacking formal property collateral or long credit histories", "Stated in paragraph one."),
            ("Factual Comprehension", "Easy", "Which real-time signals feed cash-flow underwriting with borrower consent?", ["Point-of-sale inflows, supplier invoice regularity, and utility payment timeliness", "Social media photo filters", "Physical home furniture counts", "Handwritten family letters"], "Point-of-sale inflows, supplier invoice regularity, and utility payment timeliness", "Explicitly listed in paragraph two."),
            ("Inference-Based Questions", "Medium", "What does 'thin-file' mean in lending terminology here?", ["Having scarce traditional credit-bureau history records", "Using thin printer paper", "Operating without internet access", "Zero daily sales"], "Having scarce traditional credit-bureau history records", "Inferred directly from title + paragraph one."),
            ("Statement-Based Comprehension", "Medium", "What risk outcome did early fintech cash-flow pilots observe?", ["Default rates matched or improved upon traditional secured loans despite much faster approvals.", "Defaults tripled overnight.", "Banks banned point-of-sale machines.", "Approvals lengthened to three months."], "Default rates matched or improved upon traditional secured loans despite much faster approvals.", "Closing sentence compares defaults + speed."),
        ],
    ),
    (
        "rc_mentor_feedback",
        "Workplace situations",
        "Actionable Specifics vs. Vague Praise in Code Reviews",
        (
            "Early-career graduates joining engineering teams often receive review comments polarized at two unhelpful extremes: either vague approval like "
            "'Looks good' when reviewers rush, or blunt directives like 'Rewrite this poorly structured service' without diagnostic context. Neither pattern "
            "builds lasting engineering judgment.\n\n"
            "Mentorship research shows high-leverage reviews isolate the underlying principle, point to an exact line range, explain concrete failure modes "
            "(such as race conditions under concurrent requests), and invite the author to propose an improvement. Over a single onboarding quarter, teams using "
            "principle-grounded feedback halve repeated architectural defects."
        ),
        [
            ("Main Idea Identification", "Easy", "What distinguishes high-leverage code reviews from unhelpful ones?", ["Explaining specific architectural risks and principles rather than giving vague praise or blunt unexplained rejections", "Approving every pull request in five seconds", "Rewriting junior developers' laptops silently", "Writing one-word comments permanently"], "Explaining specific architectural risks and principles rather than giving vague praise or blunt unexplained rejections", "Contrasts extremes in paragraph one with principled guidance in paragraph two."),
            ("Factual Comprehension", "Easy", "What measurable onboarding gain followed principle-grounded feedback?", ["Repeated architectural defects were cut in half over one quarter.", "Reviewers stopped leaving line comments.", "Engineers stopped writing services.", "Concurrent traffic vanished."], "Repeated architectural defects were cut in half over one quarter.", "Stated in closing sentence."),
            ("Vocabulary in Context", "Medium", "'Polarized at two unhelpful extremes' means:", ["Clustered at opposite flawed ends while missing balanced constructive middle ground", "Frozen near Earth's poles", "Encrypted cleanly", "Distributed evenly"], "Clustered at opposite flawed ends while missing balanced constructive middle ground", "Refers to vague praise vs harsh unexplained rejection."),
            ("Inference-Based Questions", "Hard", "Why does inviting the author to propose the fix accelerate skill growth?", ["Formulating the remedy forces active architectural reasoning rather than passive copy-pasting.", "Reviewers forget programming syntax.", "Authors ignore race conditions.", "Onboarding lasts ten years."], "Formulating the remedy forces active architectural reasoning rather than passive copy-pasting.", "Echoes active learning principles applied to mentoring."),
        ],
    ),
    (
        "rc_autonomous_ports",
        "Business",
        "Electrified Automated Cranes in Maritime Container Terminals",
        (
            "High-traffic seaports sit squarely at the intersection of supply-chain delays and urban diesel air pollution. Traditional straddle carriers burn "
            "hundreds of liters of diesel daily idling in container queues while human crane operators work exposed to salt spray and night glare.\n\n"
            "Leading deepwater terminals now retrofit rail-mounted electric gantry cranes paired with optical container-ID scanners and remote control consoles "
            "inside climate-controlled ops rooms. Electrification cuts terminal carbon and particulate emissions sharply while crane scheduling algorithms synchronize "
            "yard trucks so boxes move in fewer wasted shuffles."
        ),
        [
            ("Main Idea Identification", "Easy", "Which twin benefits do electrified automated terminals achieve?", ["Lower diesel air pollution and fewer wasted container moves through smarter scheduling", "Heavier diesel fuel consumption", "Banning deepwater cargo ships", "Eliminating optical scanners"], "Lower diesel air pollution and fewer wasted container moves through smarter scheduling", "Directly covers emissions + efficiency in paragraph two."),
            ("Factual Comprehension", "Easy", "Where do crane operators supervise remote consoles in modernized ports?", ["Inside climate-controlled operations rooms", "Standing atop cargo stacks in rain", "Inside diesel engine cabins only", "From offshore tugboats"], "Inside climate-controlled operations rooms", "Paragraph two states explicitly."),
            ("Inference-Based Questions", "Medium", "How do scheduling algorithms raise crane energy efficiency beyond motor electrification?", ["By minimizing redundant container reshuffles before trucks arrive", "By doubling salt spray on tracks", "By keeping trucks idling overnight", "By removing steel rails"], "By minimizing redundant container reshuffles before trucks arrive", "Connecting truck synchronization to 'fewer wasted shuffles'."),
            ("Vocabulary in Context", "Medium", "'Retrofit' means:", ["Upgrade existing port facilities with modern components rather than rebuilding from scratch", "Abandon ports completely", "Reverse ship propellers", "Sell diesel trucks cheaply"], "Upgrade existing port facilities with modern components rather than rebuilding from scratch", "Standard industrial engineering usage."),
        ],
    ),
    (
        "rc_data_literacy",
        "Education",
        "Why Visual Chart Literacy Matters Beyond Spreadsheet Formulas",
        (
            "Modern placement tests evaluate Data Interpretation aggressively because spreadsheets already execute sums and percentages faster than any graduate. "
            "Yet executives still make costly misjudgments when analysts present truncated y-axis scales that exaggerate minor dips or use pie slices that fail "
            "to sum to one hundred percent.\n\n"
            "Developing genuine visual literacy trains candidates to inspect axis origins, verify measurement units, check sample denominators, and cross-validate "
            "chart trends against underlying summary tables before drawing business conclusions."
        ),
        [
            ("Main Idea Identification", "Easy", "Why do placement tests continue emphasizing Data Interpretation despite spreadsheet automation?", ["Human judgment is still critical to spot misleading scales, verify units, and interpret trends critically.", "Spreadsheets cannot calculate sums.", "Executives refuse computers completely.", "Pie slices always total 200%."], "Human judgment is still critical to spot misleading scales, verify units, and interpret trends critically.", "Summarizes paragraphs one and two accurately."),
            ("Factual Comprehension", "Easy", "How can truncated y-axis scales distort viewer perception?", ["They make small absolute differences look visually dramatic or exaggerated.", "They turn bar graphs into text paragraphs.", "They delete units permanently.", "They speed up calculation."], "They make small absolute differences look visually dramatic or exaggerated.", "Stated in paragraph one."),
            ("Inference-Based Questions", "Hard", "Why must analysts check sample denominators alongside raw percentage changes?", ["A massive 100% jump from 1 unit to 2 units carries far less weight than a 20% gain from 10,000 units.", "Denominators replace numerators.", "Pie charts prohibit ratios.", "Tables ignore percentages."], "A massive 100% jump from 1 unit to 2 units carries far less weight than a 20% gain from 10,000 units.", "Explains practical meaning of checking denominators."),
            ("Conclusion-Based Questions", "Medium", "Which habit characterizes visually literate analysts according to paragraph two?", ["Verifying origins, units, denominators, and source tables before concluding", "Designing colorful animations first", "Ignoring axis labels altogether", "Assuming all charts use linear scales"], "Verifying origins, units, denominators, and source tables before concluding", "Directly summarizes paragraph two checklist."),
            ("Vocabulary in Context", "Medium", "In paragraph one, 'truncated' means:", ["Cut short or started above zero rather than at a full baseline", "Multiplied by ten", "Rotated upside down", "Rounded to integers"], "Cut short or started above zero rather than at a full baseline", "Refers to clipped axis ranges."),
        ],
    ),
    (
        "rc_space_debris",
        "Science",
        "Active Debris Removal in Congested Low-Earth Orbits",
        (
            "Broadband mega-constellations and earth-observation satellites have packed low-Earth orbit with thousands of active spacecraft sharing altitude "
            "bands alongside decades-old spent rocket stages. At orbital velocities exceeding seven kilometers per second, even a paint fleck or stray bolt "
            "strikes with bullet-like kinetic energy capable of crippling solar arrays or triggering cascading fragments.\n\n"
            "International spaceflight agencies increasingly mandate five-year post-mission deorbiting rules alongside active servicing missions using robotic "
            "capture arms or magnetic harpoons to tug defunct satellites safely down into controlled atmospheric burn-up."
        ),
        [
            ("Main Idea Identification", "Easy", "Why does even tiny orbital debris threaten spacecraft catastrophically?", ["Extreme orbital speeds over 7 km/s give small fragments immense destructive kinetic energy.", "Space debris weighs more than planets.", "Batteries attract paint magnetically.", "All satellites orbit under water."], "Extreme orbital speeds over 7 km/s give small fragments immense destructive kinetic energy.", "Directly explained in paragraph one."),
            ("Factual Comprehension", "Easy", "What post-mission requirement are agencies enforcing to curb orbital crowding?", ["Deorbiting satellites within five years after completing operational life", "Launching defunct rockets higher into infinity", "Wrapping satellites in paper", "Halting weather observations"], "Deorbiting satellites within five years after completing operational life", "Mentioned in paragraph two."),
            ("Inference-Based Questions", "Hard", "What risk does 'cascading fragments' imply?", ["Each high-speed collision creates hundreds of new projectiles that trigger further collisions.", "Fragments float peacefully into museums.", "Solar arrays generate thicker bolts.", "Atmospheric drag freezes satellites forever."], "Each high-speed collision creates hundreds of new projectiles that trigger further collisions.", "Describes Kessler-style chain collisions."),
            ("Vocabulary in Context", "Medium", "'Defunct' in paragraph two means:", ["No longer functioning or active", "Newly launched today", "Powered by fusion", "Made strictly of wood"], "No longer functioning or active", "Applies to retired/non-functional satellites."),
            ("Author's Tone", "Medium", "The author treats active debris servicing missions as:", ["A necessary engineering safeguard to preserve safe shared orbital corridors", "Science fiction entertainment", "A wasteful publicity stunt", "Impossible physics"], "A necessary engineering safeguard to preserve safe shared orbital corridors", "Practical, constructive framing."),
        ],
    ),
    (
        "rc_privacy_design",
        "Society",
        "Data Minimization as Privacy-by-Design",
        (
            "Whenever consumer applications harvest broad location histories, contact books, and browsing habits indiscriminately 'just in case future models "
            "need them,' every unencrypted backup becomes an oversized breach liability. Privacy-by-design flips default data engineering toward strict "
            "minimization: collect only fields essential for the explicit user task and discard ephemeral identifiers promptly once completed.\n\n"
            "Far from crippling personalization, disciplined teams achieve strong relevance using anonymized cohort aggregates and on-device inference "
            "while sparing organizations immense regulatory penalties and user trust erosion."
        ),
        [
            ("Main Idea Identification", "Medium", "What is the core principle of data minimization described in the passage?", ["Collect only task-essential data and purge identifiers promptly instead of hoarding raw user logs", "Store all contacts forever unencrypted", "Disable all user features cleanly", "Sell location histories nightly"], "Collect only task-essential data and purge identifiers promptly instead of hoarding raw user logs", "Defined in paragraph one."),
            ("Factual Comprehension", "Easy", "How can teams maintain personalization without storing invasive central user histories?", ["Through anonymized cohort aggregates and on-device inference", "By asking users for passports daily", "By logging keystrokes permanently", "By disabling security firewalls"], "Through anonymized cohort aggregates and on-device inference", "Explicitly stated in paragraph two."),
            ("Inference-Based Questions", "Hard", "Why does hoarding unneeded data increase organizational financial risk?", ["Larger sensitive archives amplify breach exposure and regulatory fines if compromised.", "Hard drives earn interest payments.", "Anonymized numbers violate math.", "Backup storage increases site speed."], "Larger sensitive archives amplify breach exposure and regulatory fines if compromised.", "Connects breach liability + regulatory penalties."),
            ("Vocabulary in Context", "Easy", "'Indiscriminately' means:", ["Without careful selection or clear necessity", "With strict mathematical filtering", "Only on weekends", "By unanimous vote"], "Without careful selection or clear necessity", "Contrasts directly with task-essential collection."),
        ],
    ),
    (
        "rc_public_transit",
        "Society",
        "Dedicated Bus Rapid Transit Lanes and Commuter Equity",
        (
            "When municipal planners widen urban roads without dedicated transit lanes, induced driving rapidly fills new tarmac within three years, "
            "leaving buses trapped in the exact same gridlock as single-occupant sedans. Bus Rapid Transit (BRT) corridors resolve this bottleneck by giving "
            "articulated buses physically separated center lanes, level boarding platforms, and off-board fare validation.\n\n"
            "With buses gliding reliably past stationary car queues every three minutes, average commuter speeds rival light rail at one-tenth of "
            "underground construction cost, benefiting essential workers and students most directly."
        ),
        [
            ("Main Idea Identification", "Easy", "Why does widening ordinary highways often fail to eliminate long-term traffic congestion?", ["Extra road space encourages additional driving until gridlock returns.", "Concrete shrinks overnight.", "Buses weigh less than bicycles.", "Students refuse to commute."], "Extra road space encourages additional driving until gridlock returns.", "Refers directly to induced driving in paragraph one."),
            ("Factual Comprehension", "Easy", "How does BRT compare financially and operationally to underground light rail?", ["It delivers comparable commuter speeds at roughly one-tenth the construction cost.", "It costs ten times more per kilometer.", "It excludes boarding platforms.", "It runs only at midnight."], "It delivers comparable commuter speeds at roughly one-tenth the construction cost.", "Stated in paragraph two."),
            ("Inference-Based Questions", "Medium", "Why does off-board fare validation speed up BRT service?", ["Passengers pay before doors open, shortening station dwell times sharply.", "Drivers collect coins slowly from every rider inside the aisle.", "Buses skip stations completely.", "Platforms lack roofs."], "Passengers pay before doors open, shortening station dwell times sharply.", "Standard transit speedup from pre-boarding ticketing."),
            ("Vocabulary in Context", "Medium", "'Articulated buses' refers to:", ["Long high-capacity buses joined cleanly with a flexible hinged midsection", "Buses that speak English", "Two-seat sports cars", "Subway locomotives"], "Long high-capacity buses joined cleanly with a flexible hinged midsection", "Transit vehicle term."),
        ],
    ),
]

assert sum(len(spec[4]) for spec in RC_PASSAGE_SPECS) == 96, f"Expected 96 new RC questions, got {sum(len(spec[4]) for spec in RC_PASSAGE_SPECS)}"


CLOZE_PASSAGES: List[Tuple[str, str, str, List[Tuple[str, str, str, List[str], str, str]]]] = [
    (
        "grp_va_cloze_02",
        "Cloze Passage: Ethical AI Deployment in Hiring",
        (
            "Automated resume screeners help campus recruiters shortlist candidates rapidly, yet uncalibrated algorithms can silently "
            "[1] historical biases present in legacy hiring folders. Responsible engineering teams [2] every ranking feature through "
            "fairness audits before enabling live scoring. Furthermore, transparent systems provide [3] explanations showing why "
            "a technical gap lowered a match grade, allowing students to [4] specific coursework constructively rather than facing "
            "opaque rejection."
        ),
        [
            ("[1]", "Easy", "Select the right word for blank [1]:", ["amplify", "cure", "delete", "celebrate"], "amplify", "Uncalibrated models repeat and amplify past dataset biases."),
            ("[2]", "Medium", "Select the right word for blank [2]:", ["scrutinize", "conceal", "abandon", "forbid"], "scrutinize", "Teams examine ('scrutinize') features during fairness audits."),
            ("[3]", "Easy", "Select the right word for blank [3]:", ["actionable", "cryptic", "empty", "arbitrary"], "actionable", "Transparent systems offer clear, actionable explanations."),
            ("[4]", "Medium", "Select the right word for blank [4]:", ["pursue", "evade", "ignore", "suppress"], "pursue", "Students can constructively pursue relevant courses to close gaps."),
        ],
    ),
    (
        "grp_va_cloze_03",
        "Cloze Passage: Urban Flood Resilience",
        (
            "Coastal megacities face escalating storm-surge risks as impervious concrete pavements [1] natural rainwater absorption. "
            "Progressive civic planners deploy 'sponge city' wetlands and permeable street pavers that [2] excess runoff cleanly "
            "below ground. Rather than relying solely on costly concrete seawalls, hybrid green-gray designs [3] ecosystem biodiversity "
            "while safeguarding transit corridors from [4] seasonal disruptions and protecting municipal infrastructure budgets [5]."
        ),
        [
            ("[1]", "Medium", "Select the right word for blank [1]:", ["obstruct", "accelerate", "improve", "generate"], "obstruct", "Impervious concrete blocks ('obstructs') ground absorption."),
            ("[2]", "Easy", "Select the right word for blank [2]:", ["channel", "freeze", "evaporate", "boil"], "channel", "Permeable pavers channel runoff cleanly underground."),
            ("[3]", "Medium", "Select the right word for blank [3]:", ["nurture", "erode", "prohibit", "deplete"], "nurture", "Green wetlands support ('nurture') biodiversity."),
            ("[4]", "Medium", "Select the right word for blank [4]:", ["crippling", "pleasant", "trivial", "festive"], "crippling", "Safeguards corridors against severely disruptive ('crippling') floods."),
            ("[5]", "Hard", "Select the right word for blank [5]:", ["simultaneously", "accidentally", "reluctantly", "separately"], "simultaneously", "Delivers protection and budget savings concurrently ('simultaneously')."),
        ],
    ),
    (
        "grp_va_cloze_04",
        "Cloze Passage: Database Query Optimization",
        (
            "Even a clean user interface feels sluggish when backend queries perform full table scans across millions of unindexed rows. "
            "By examining execution plans first, engineers pinpoint exact columns needing composite indexes that [1] lookup latency "
            "from seconds to milliseconds. Still, indexing carries a subtle [2]: every write operation must update index trees, "
            "so over-indexing heavily modified tables can [3] write throughput. Careful benchmarking therefore balances rapid reads "
            "against [4] write overhead while avoiding [5] storage bloat."
        ),
        [
            ("[1]", "Easy", "Select the right word for blank [1]:", ["slash", "inflate", "delay", "corrupt"], "slash", "Indexes sharply reduce ('slash') read lookup time."),
            ("[2]", "Medium", "Select the right word for blank [2]:", ["trade-off", "guarantee", "shortcut", "ban"], "trade-off", "Gaining read speed at write expense is a classic engineering trade-off."),
            ("[3]", "Medium", "Select the right word for blank [3]:", ["degrade", "double", "protect", "verify"], "degrade", "Excessive index updates slow ('degrade') write speed."),
            ("[4]", "Medium", "Select the right word for blank [4]:", ["predictable", "infinite", "random", "absent"], "predictable", "Benchmarking verifies predictable, bounded write overhead."),
            ("[5]", "Hard", "Select the right word for blank [5]:", ["unwarranted", "essential", "helpful", "compact"], "unwarranted", "Avoids unnecessary ('unwarranted') storage growth."),
        ],
    ),
    (
        "grp_va_cloze_05",
        "Cloze Passage: Collaborative Technical Presentations",
        (
            "Strong engineers do not merely write clean code; they persuade stakeholders by framing complex architectures in clear human language. "
            "Rather than opening with obscure file names, compelling presenters [1] the business problem first so non-technical listeners "
            "grasp why the effort matters. Next, concise visual diagrams [2] data flows cleanly without overwhelming slides. Finally, "
            "acknowledging known limitations builds immediate [3] with reviewers, turning skeptical audits into [4] problem-solving dialogues "
            "that yield [5] consensus."
        ),
        [
            ("[1]", "Easy", "Select the right word for blank [1]:", ["articulate", "hide", "omit", "whisper"], "articulate", "Good speakers state ('articulate') the core business need upfront."),
            ("[2]", "Easy", "Select the right word for blank [2]:", ["depict", "confuse", "erase", "conceal"], "depict", "Diagrams visually depict data flows."),
            ("[3]", "Medium", "Select the right word for blank [3]:", ["credibility", "hostility", "panic", "boredom"], "credibility", "Honesty about constraints earns listener credibility."),
            ("[4]", "Medium", "Select the right word for blank [4]:", ["constructive", "hostile", "silent", "futile"], "constructive", "Turns tense reviews into constructive dialogue."),
            ("[5]", "Hard", "Select the right word for blank [5]:", ["durable", "fragile", "accidental", "temporary"], "durable", "Produces lasting ('durable') cross-team consensus."),
        ],
    ),
    (
        "grp_va_cloze_06",
        "Cloze Passage: Clean Hydrogen Steelmaking",
        (
            "Primary steel production accounts for roughly eight percent of global carbon emissions because traditional blast furnaces burn coking coal "
            "to strip oxygen from iron ore. Pilot plants in Northern Europe replace coal with green hydrogen generated from wind turbines, producing "
            "pure water vapor as the sole [1]. While electrolysis capacity remains the primary cost [2], falling renewable electricity prices continue "
            "to [3] economic parity. Industry consortia expect early automotive buyers to [4] initial green-steel premiums until gigawatt-scale "
            "electrolyzers mature [5]."
        ),
        [
            ("[1]", "Easy", "Select the right word for blank [1]:", ["byproduct", "fuel", "pollutant", "shortage"], "byproduct", "Hydrogen + oxygen produces water vapor as its only chemical byproduct."),
            ("[2]", "Medium", "Select the right word for blank [2]:", ["hurdle", "reward", "discount", "shortcut"], "hurdle", "Electrolyzer cost is the main economic hurdle."),
            ("[3]", "Medium", "Select the right word for blank [3]:", ["accelerate", "block", "reverse", "ignore"], "accelerate", "Cheaper renewables bring cost parity closer ('accelerate')."),
            ("[4]", "Hard", "Select the right word for blank [4]:", ["absorb", "ban", "counterfeit", "avoid"], "absorb", "Early adopters absorb higher initial unit premiums."),
            ("[5]", "Hard", "Select the right word for blank [5]:", ["commercially", "silently", "temporarily", "accidentally"], "commercially", "Until full commercial-scale maturity lowers costs."),
        ],
    ),
    (
        "grp_va_cloze_07",
        "Cloze Passage: Behavioral Ergonomics in Exam Interfaces",
        (
            "Thoughtful exam UI design lowers extraneous cognitive load so test-takers devote full mental bandwidth to solving problems rather than "
            "hunting buttons. Consistent question palettes, clear timers, and responsive typography [1] unnecessary visual fatigue during long sessions. "
            "Furthermore, instant non-intrusive status indicators reassure students that answers remain safely [2] even if campus Wi-Fi drops briefly, "
            "preventing [3] panic while preserving strict [4] rules and ensuring [5] evaluation."
        ),
        [
            ("[1]", "Easy", "Select the right word for blank [1]:", ["minimize", "double", "cause", "prolong"], "minimize", "Clean typography lowers ('minimizes') eye fatigue."),
            ("[2]", "Easy", "Select the right word for blank [2]:", ["persisted", "deleted", "scrambled", "exposed"], "persisted", "Local + server caching keeps selected responses safely persisted."),
            ("[3]", "Medium", "Select the right word for blank [3]:", ["needless", "useful", "helpful", "calm"], "needless", "Status assurance avoids unnecessary ('needless') anxiety."),
            ("[4]", "Medium", "Select the right word for blank [4]:", ["proctoring", "cooking", "driving", "banking"], "proctoring", "Matches formal assessment rule enforcement."),
            ("[5]", "Hard", "Select the right word for blank [5]:", ["equitable", "biased", "random", "careless"], "equitable", "Protects fair ('equitable') grading for every student."),
        ],
    ),
]


def build_reading_comprehension_and_cloze() -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    groups: List[Dict[str, Any]] = []
    questions: List[Dict[str, Any]] = []

    for slug, domain, title, content, qlist in RC_PASSAGE_SPECS:
        gid = f"grp_va_{slug}"
        groups.append({
            "id": gid,
            "groupType": "passage",
            "category": "Verbal Ability",
            "topic": "Reading Comprehension",
            "subtopic": "Passage-Based Questions",
            "domain": domain,
            "title": title,
            "instructions": "Read the passage carefully and answer the linked comprehension questions.",
            "content": content,
            "difficulty": "Medium",
        })
        for idx, (subtopic, diff, stem, opts, ans, exp) in enumerate(qlist, start=1):
            item = _q("va_rc", "Reading Comprehension", subtopic, "passage_mcq", diff, f"[{title}] {stem}", opts, ans, exp)
            item["id"] = f"va_{slug}_{idx:02d}"
            item["groupId"] = gid
            item["passageId"] = gid
            questions.append(item)

    for gid, title, content, qlist in CLOZE_PASSAGES:
        groups.append({
            "id": gid,
            "groupType": "passage",
            "category": "Verbal Ability",
            "topic": "Sentence Arrangement and Completion",
            "subtopic": "Cloze Test",
            "title": title,
            "instructions": "Read the short passage carefully and choose the most accurate word for each numbered blank.",
            "content": content,
            "difficulty": "Medium",
        })
        for idx, (blank_lbl, diff, stem, opts, ans, exp) in enumerate(qlist, start=1):
            item = _q("va_clz", "Sentence Arrangement and Completion", "Cloze Test", "cloze", diff, f"[{title}] {stem}", opts, ans, exp)
            item["id"] = f"va_{gid.replace('grp_va_', '')}_{idx:02d}"
            item["groupId"] = gid
            item["passageId"] = gid
            item["blankLabel"] = blank_lbl
            questions.append(item)

    return groups, questions


def build_other_sentence_arrangement_questions() -> List[Dict[str, Any]]:
    """Build 67 remaining unique Sentence Arrangement & Completion items (29 Cloze + 67 = 96 new -> 100 total)."""
    items: List[Dict[str, Any]] = []

    # 1. Para Jumbles (16 new + 1 existing = 17)
    pj_specs = [
        ("Easy", "P: First, gather all monthly expense receipts.\nQ: Finally, reconcile the closing bank balance.\nR: Next, categorize recurring software subscriptions.\nS: Then total each cost center cleanly.", ["P R S Q", "P S R Q", "R P S Q", "Q P R S"], "P R S Q", "Logical accounting workflow: gather (P) -> categorize (R) -> sum (S) -> reconcile (Q)."),
        ("Easy", "P: Water evaporates from sunlit oceans.\nQ: Rain eventually replenishes mountain rivers.\nR: Condensed droplets form dense clouds overhead.\nS: Rising vapor cools in the upper atmosphere.", ["P S R Q", "P R S Q", "S P R Q", "Q R S P"], "P S R Q", "Hydrological cycle: evaporation (P) -> cooling (S) -> condensation/clouds (R) -> rain (Q)."),
        ("Easy", "P: Read every option completely before clicking.\nQ: First, carefully parse what the stem asks.\nR: Finally, confirm your choice and move forward.\nS: Eliminate clearly inconsistent choices next.", ["Q P S R", "P Q S R", "Q S P R", "R Q P S"], "Q P S R", "Exam solving flow: read stem (Q) -> read options (P) -> eliminate (S) -> confirm (R)."),
        ("Easy", "P: Fresh seeds are sown in moist topsoil.\nQ: Ripened golden grain is harvested in autumn.\nR: Gentle irrigation nourishes tender sprouts.\nS: Sunlight fuels steady leafy growth.", ["P R S Q", "P S R Q", "R P Q S", "Q S R P"], "P R S Q", "Crop sequence: sow (P) -> water sprouts (R) -> grow (S) -> harvest (Q)."),
        ("Medium", "P: However, isolated raw averages often mask wide regional inequality.\nQ: Therefore, analysts pair mean metrics with quartile spreads.\nR: Average household income looks reassuring on national charts.\nS: Examining bottom-quartile trends reveals affordability stress quickly.", ["R P S Q", "R S P Q", "P R S Q", "Q R P S"], "R P S Q", "Introduces national average (R) -> contrast 'However' (P) -> evidence (S) -> conclusion 'Therefore' (Q)."),
        ("Medium", "P: Without automated tests, refactoring triggers silent fear across teams.\nQ: Comprehensive test suites liberate engineers to simplify code boldly.\nR: Over months, software modules accumulate tangled dependencies.\nS: Passing checks confirm behavior stays intact after structural cleanup.", ["R P Q S", "P R Q S", "Q R P S", "R Q S P"], "R P Q S", "Problem growth (R) -> fear without tests (P) -> solution (Q) -> confirmation (S)."),
        ("Medium", "P: Early steam locomotives hauled coal slowly along short mine tracks.\nQ: Today, electrified high-speed rail links distant cities in hours.\nR: Steel rails and standardized gauges soon connected national ports.\nS: Reliable freight scheduling transformed nineteenth-century commerce.", ["P R S Q", "P S R Q", "R P S Q", "Q S R P"], "P R S Q", "Chronological rail evolution: early mine steam (P) -> national gauges (R) -> commerce impact (S) -> modern rail (Q)."),
        ("Medium", "P: Before deploying AI tools, institutions must verify clean document extraction.\nQ: Scanning distorted PDFs without layout recovery scrambles multi-column text.\nR: Accurate preprocessing thus forms the bedrock of trustworthy summarization.\nS: Sorted column geometry restores crisp sentence order reliably.", ["P Q S R", "Q P S R", "P S Q R", "R P Q S"], "P Q S R", "Mandate (P) -> failure without it (Q) -> geometry fix (S) -> takeaway 'thus' (R)."),
        ("Medium", "P: Many startups fail not from slow code, but from solving imaginary user pain.\nQ: Validating real workflows with ten prospective customers cuts wasted build time.\nR: Teams often fall in love with complex architecture prematurely.\nS: Iterative prototypes then refine exactly what buyers actually value.", ["P R Q S", "R P Q S", "Q P R S", "P Q S R"], "P R Q S", "Core thesis (P) -> engineering trap (R) -> customer validation (Q) -> prototype iteration (S)."),
        ("Medium", "P: Passive scrolling leaves facts disconnected inside working memory.\nQ: Summarizing key concepts aloud forces immediate synthesis.\nR: This deliberate recall strengthens neural pathways for exam day.\nS: Active self-testing therefore beats passive rereading consistently.", ["P Q R S", "Q P R S", "P R Q S", "S P Q R"], "P Q R S", "Problem (P) -> strategy (Q) -> cognitive effect (R) -> conclusion (S)."),
        ("Hard", "P: Ironically, raising speed limits along urban arterials rarely reduces total commute duration.\nQ: Bottlenecks instead cluster more densely at downstream signalized intersections.\nR: Smooth, synchronized 45 km/h green-wave corridors move far more commuters hourly.\nS: Drivers briefly accelerate between lights only to brake longer at queues.", ["P S Q R", "P Q S R", "S P Q R", "R P S Q"], "P S Q R", "Paradox (P) -> driver behavior (S) -> downstream queueing (Q) -> superior alternative (R)."),
        ("Hard", "P: Historians once assumed ancient trade routes followed rigid single paths.\nQ: Chemical analysis of volcanic obsidian tools overturned that narrow view.\nR: Identical quarry signatures surfaced across dozens of disparate coastal settlements.\nS: Prehistoric mariners clearly navigated flexible, interconnected maritime networks.", ["P Q R S", "P R Q S", "Q R P S", "P Q S R"], "P Q R S", "Old assumption (P) -> scientific overturn (Q) -> specific evidence (R) -> new synthesis (S)."),
        ("Hard", "P: Consequently, zero-sum assumptions often blind negotiators to joint value creation.\nQ: Expanding shared benefits first lets both partners exit markedly better off.\nR: Naive bargaining frames every concession strictly as one side's painful loss.\nS: Yet partners rarely assign identical priority to timing, volume, and warranty terms.", ["R S P Q", "R P S Q", "P R S Q", "S R Q P"], "R S P Q", "Naive premise (R) -> nuance 'Yet' (S) -> consequence 'Consequently' (P) -> solution (Q)."),
        ("Hard", "P: Rather than outlawing ambiguity outright, creative contracts price risk transparently.\nQ: Rigid clauses collapse when unprecedented supply shocks alter raw costs.\nR: Indexed adjustment formulas keep partnerships intact across volatile commodity cycles.\nS: Flexibility paired with verifiable benchmarks prevents costly litigation later.", ["Q P R S", "P Q R S", "Q R P S", "R Q S P"], "Q P R S", "Weakness of rigidity (Q) -> alternative philosophy (P) -> mechanism (R) -> outcome (S)."),
        ("Medium", "P: Sunlight warms ocean surface waters differentially across latitudes.\nQ: Global wind belts redistribute this thermal energy across continents.\nR: Warm equatorial air rises smoothly and drifts poleward aloft.\nS: Without atmospheric circulation, polar winters would turn far harsher.", ["P R Q S", "P Q R S", "R P Q S", "Q P R S"], "P R Q S", "Cause (P) -> rising convection (R) -> global belts (Q) -> counterfactual consequence (S)."),
        ("Easy", "P: Always wash fresh produce thoroughly under clean running water.\nQ: Chop vegetables evenly so pieces roast at matching rates.\nR: Preheat the oven while prepping ingredients neatly.\nS: Season lightly before arranging everything across the tray.", ["P R Q S", "R P Q S", "P Q R S", "Q P S R"], "P R Q S", "Natural culinary sequence: wash (P) -> preheat oven while prepping (R) -> chop evenly (Q) -> season/arrange (S)."),
    ]
    for d, s, opts, ans, exp in pj_specs:
        items.append(_q("va_sa_pj", "Sentence Arrangement and Completion", "Para Jumbles", "rearrangement", d, f"Arrange sentences P, Q, R, S in logical order:\n{s}", opts, ans, exp))

    # 2. Sentence Rearrangement (14 items)
    sr_specs = [
        ("Easy", "1: Transparent data practices\nP: rather than burying clauses\nQ: earn lasting student trust\nR: inside unread legal footnotes", ["Q P R", "P Q R", "R P Q", "Q R P"], "Q P R", "'Transparent data practices earn lasting student trust rather than burying clauses inside unread legal footnotes.'"),
        ("Easy", "1: Every scheduled assessment\nP: until all network retries finish\nQ: guards against duplicate scores\nR: via database transactions", ["Q R P", "P Q R", "R Q P", "Q P R"], "Q R P", "Subject -> verb ('guards against duplicate scores') -> method ('via...') -> limit ('until...')."),
        ("Easy", "1: Clear visual dashboards\nP: spot weak quantitative topics\nQ: early in the semester\nR: help advisors and students", ["R P Q", "P R Q", "Q P R", "R Q P"], "R P Q", "'help advisors and students spot weak quantitative topics early in the semester.'"),
        ("Medium", "1: Clean modular components\nP: across student and faculty pages\nQ: prevent duplicated UI logic\nR: while accelerating regression testing", ["Q P R", "P Q R", "R Q P", "Q R P"], "Q P R", "Verb phrase ('prevent...') -> scope ('across...') -> secondary benefit ('while...')."),
        ("Medium", "1: The revised proctoring policy\nP: before terminating any live exam session\nQ: issues a clear warning first\nR: on a single accidental focus loss", ["Q R P", "R Q P", "P Q R", "Q P R"], "Q R P", "'issues a clear warning first on a single accidental focus loss before terminating any live exam session.'"),
        ("Medium", "1: Separating answer keys\nP: from public question payloads\nQ: even if curious users inspect network traffic\nR: guarantees strict exam confidentiality", ["P R Q", "R P Q", "Q P R", "P Q R"], "P R Q", "'Separating answer keys from public question payloads guarantees strict exam confidentiality even if...'"),
        ("Medium", "1: Balanced mock tests\nP: across verbal and data interpretation\nQ: expose time-management blind spots\nR: long before placement drives open", ["Q P R", "P Q R", "R Q P", "Q R P"], "Q P R", "'expose time-management blind spots across verbal and data interpretation long before...'"),
        ("Medium", "1: Disciplined post-incident reviews\nP: focus on systemic safeguards\nQ: rather than blaming individual developers\nR: when production alerts fire", ["P Q R", "Q P R", "R P Q", "P R Q"], "P Q R", "'focus on systemic safeguards rather than blaming individual developers when production alerts fire.'"),
        ("Medium", "1: Multi-season agricultural studies\nP: confirm that microbial soil restoration\nQ: without forcing sudden yield sacrifices\nR: lowers synthetic fertilizer dependency", ["P R Q", "R P Q", "P Q R", "Q P R"], "P R Q", "'confirm that microbial soil restoration lowers synthetic fertilizer dependency without forcing...'"),
        ("Hard", "1: High-albedo cool pavements\nP: during peak summer afternoons\nQ: substantially curb heat retention\nR: when paired with shaded transit corridors", ["Q P R", "R Q P", "P Q R", "Q R P"], "Q P R", "'substantially curb heat retention during peak summer afternoons when paired with shaded transit corridors.'"),
        ("Hard", "1: Scarcely had the updated rule\nP: when compliance queries dropped\nQ: across every academic department\nR: been published by the coordinator", ["R P Q", "P R Q", "Q R P", "R Q P"], "R P Q", "Passive inverted past perfect: 'Scarcely had the updated rule been published by the coordinator when compliance queries dropped across every academic department.'"),
        ("Hard", "1: What transforms passive familiarity\nP: into durable analytical skill\nQ: from genuine memory first\nR: is attempting unseen problems", ["P R Q", "R P Q", "Q R P", "P Q R"], "P R Q", "'What transforms passive familiarity into durable analytical skill is attempting unseen problems from genuine memory first.'"),
        ("Hard", "1: Notwithstanding tight compute limits,\nP: delivered sub-second analytics queries\nQ: the streamlined schema\nR: across five thousand active records", ["Q P R", "P Q R", "R Q P", "Q R P"], "Q P R", "Subject ('the streamlined schema') -> verb ('delivered...') -> scale ('across...')."),
        ("Easy", "1: Verified numerical datasets\nP: render responsive charts accurately\nQ: with crisp units and readable legends\nR: across desktop and mobile screens", ["P Q R", "Q P R", "R P Q", "P R Q"], "P Q R", "Flows naturally P -> Q -> R."),
    ]
    for d, s, opts, ans, exp in sr_specs:
        items.append(_q("va_sa_sr", "Sentence Arrangement and Completion", "Sentence Rearrangement", "rearrangement", d, f"Complete the opening stem '1:' by ordering parts P, Q, R correctly:\n{s}", opts, ans, exp))

    # 3. Sentence Completion (14 items)
    scmp_specs = [
        ("Easy", "Because the morning train arrived twenty minutes late, ________.", ["the onboarding team shifted the keynote welcome forward seamlessly.", "all passengers decided never to commute anywhere.", "railroads dismantled every bridge instantly.", "watches automatically rolled backward two hours."], "the onboarding team shifted the keynote welcome forward seamlessly.", "Reasonable, coherent administrative response to a delay."),
        ("Easy", "Although modern code editors flag syntax typos instantly, ________.", ["engineers must still reason carefully about business-logic edge cases.", "nobody needs to test algorithms ever again.", "compilers write user interviews on their own.", "databases stop storing numbers."], "engineers must still reason carefully about business-logic edge cases.", "'Although' introduces concession highlighting remaining human reasoning."),
        ("Easy", "To prevent accidental score tampering from browser consoles, ________.", ["final exam evaluations execute exclusively on the authenticated FastAPI backend.", "buttons change colors hourly.", "students type grades manually.", "servers turn off encryption."], "final exam evaluations execute exclusively on the authenticated FastAPI backend.", "Server-side grading closes client-console manipulation."),
        ("Medium", "Had the committee audited the historical sample dataset earlier, ________.", ["they would have spotted the missing unit labels before launch.", "they will delete every dashboard permanently.", "students had skipped arithmetic.", "charts would run backwards."], "they would have spotted the missing unit labels before launch.", "Third conditional requires 'would have + past participle'."),
        ("Medium", "Unless city planners integrate reliable last-mile bus feeders, ________.", ["even gleaming metro stations struggle to attract suburban commuters out of cars.", "cars evaporate rapidly at noon.", "highways become silent libraries.", "metro tickets turn free automatically."], "even gleaming metro stations struggle to attract suburban commuters out of cars.", "Captures negative condition consequence cleanly."),
        ("Medium", "While shorter release cycles accelerate feature feedback, ________.", ["skipping automated regression checks quietly raises production incident rates.", "engineers refuse monitors permanently.", "users dislike fast fixes.", "servers stop recording timestamps."], "skipping automated regression checks quietly raises production incident rates.", "Balanced engineering trade-off completion."),
        ("Medium", "Since Reading Comprehension questions share one common passage, ________.", ["bundling sibling questions preserves full textual context even when items are shuffled.", "every sentence must repeat inside each button.", "passages vanish after question one.", "options omit letters completely."], "bundling sibling questions preserves full textual context even when items are shuffled.", "Directly reflects shared context integrity."),
        ("Medium", "Far from stifling technical creativity, explicit interface contracts ________.", ["empower independent modules to evolve rapidly without breaking peers.", "force every app to show blank screens.", "ban unit testing forever.", "slow network packets artificially."], "empower independent modules to evolve rapidly without breaking peers.", "Highlights enabling power of clear API contracts."),
        ("Medium", "Unlike qualitative opinion polls, reproducible numerical datasets ________.", ["permit auditors to recompute percentages and verify every stated conclusion.", "never require clear measurement units.", "always display pie slices equaling 150%.", "hide source tables permanently."], "permit auditors to recompute percentages and verify every stated conclusion.", "Contrasts auditable quantitative traceability against subjective polls."),
        ("Hard", "Only when diagnostic metrics track topic-level errors alongside raw scores ________.", ["can mentors design targeted remediation drills for each student cohort.", "do universities cancel mathematics.", "should dashboards turn dark silently.", "do timers count upward indefinitely."], "can mentors design targeted remediation drills for each student cohort.", "Follows 'Only when ...' auxiliary inversion ('can mentors design...')."),
        ("Hard", "Because raw transaction volume varies wildly by branch size, ________.", ["normalizing complaints per thousand active users enables fair comparison.", "larger branches always rank lowest mechanically.", "audit teams ignore totals altogether.", "pie charts remove percentages."], "normalizing complaints per thousand active users enables fair comparison.", "Applies accurate analytical rate normalization."),
        ("Hard", "Were developers to cache private user tokens in shared public state, ________.", ["subsequent requests could leak sensitive records across accounts.", "browsers would render fonts twice as brightly.", "CPUs would execute faster cleanly.", "exams would grade themselves offline."], "subsequent requests could leak sensitive records across accounts.", "Inverted second conditional expressing concrete security risk."),
        ("Hard", "So intricate was the multi-floor seating constraint that ________.", ["candidates needed an explicit grid sketch before answering question one.", "every floor vanished instantly.", "nobody read clue two.", "answers turned numerical."], "candidates needed an explicit grid sketch before answering question one.", "Natural 'So ... that ...' consequence."),
        ("Easy", "By practicing diverse verbal and DI sets regularly, ________.", ["candidates build calm pacing and steady accuracy under placement timers.", "timers disappear completely.", "companies skip offers.", "dictionaries grow shorter."], "candidates build calm pacing and steady accuracy under placement timers.", "Clear positive preparation outcome."),
    ]
    for d, s, opts, ans, exp in scmp_specs:
        items.append(_q("va_sa_cmp", "Sentence Arrangement and Completion", "Sentence Completion", "fill_blank", d, s, opts, ans, exp))

    # 4. Sentence Improvement (13 items)
    si_specs = [
        ("Easy", "Improve the bracketed phrase: 'Neither the coach [nor the players was] happy with the sloppy warmup.'", ["nor the players were", "nor players is", "or the players were", "No improvement"], "nor the players were", "Nearer plural noun 'players' governs plural verb 'were'."),
        ("Easy", "Improve the bracketed phrase: 'She prefers working on live datasets [than reading] static summaries.'", ["to reading", "over than reading", "from reading", "No improvement"], "to reading", "'Prefer' collocates idiomatically with 'to' ('prefers X to Y')."),
        ("Easy", "Improve the bracketed phrase: 'The team has been developing this engine [since three years].'", ["for three years", "from three years", "since three years ago", "No improvement"], "for three years", "Duration periods take 'for'; specific starting points take 'since'."),
        ("Medium", "Improve the bracketed phrase: 'More students than ever [is practicing] daily in the verbal arena.'", ["are practicing", "was practicing", "has practiced", "No improvement"], "are practicing", "Plural subject 'More students' takes plural verb 'are practicing'."),
        ("Medium", "Improve the bracketed phrase: 'Not only did she optimize the query, [she also documented] the schema clearly.'", ["but she also documented", "and documented also", "so also documented", "No improvement"], "but she also documented", "Correlative pair requires 'Not only ... but also ...'."),
        ("Medium", "Improve the bracketed phrase: 'Each applicant must upload [their] verified portfolio before noon.'", ["his or her (or consistent 'their'—best formal single match: 'his or her' / 'a')]", "its", "themselves", "ours"], "his or her (or consistent 'their'—best formal single match: 'his or her' / 'a')", "Wait — let's rewrite cleanly without ambiguity so standard modern grammar has ONE crisp choice!"),
        ("Medium", "Improve the bracketed phrase: 'Had we noticed the unit typo earlier, we [would fix] it before publishing.'", ["would have fixed", "will fix", "fixed", "No improvement"], "would have fixed", "Third conditional main clause requires 'would have + past participle'."),
        ("Medium", "Improve the bracketed phrase: 'Despite [of facing] initial delays, the satellite entered orbit cleanly.'", ["facing", "having face", "to face", "No improvement"], "facing", "'Despite' never takes 'of' ('Despite facing...' or 'In spite of facing...')."),
        ("Medium", "Improve the bracketed phrase: 'The auditor asked [that why had the report] skipped verification steps.'", ["why the report had", "that why the report had", "why did the report", "No improvement"], "why the report had", "Indirect wh-questions omit 'that' and use statement word order."),
        ("Hard", "Improve the bracketed phrase: 'Rarely [the platform witnesses] such high participation across every department.'", ["does the platform witness", "witnessed the platform", "the platform witnessing", "No improvement"], "does the platform witness", "Negative adverb 'Rarely' at clause start triggers auxiliary inversion."),
        ("Hard", "Improve the bracketed phrase: 'The latency of our cloud endpoint is lower [than legacy tools].'", ["than that of legacy tools", "than legacy tool's", "as legacy tools", "No improvement"], "than that of legacy tools", "Compares 'latency of X' equitably with 'that (latency) of legacy tools'."),
        ("Hard", "Improve the bracketed phrase: 'I would rather you [submit] the finalized blueprint before tomorrow evening.'", ["submitted", "submitting", "will submit", "No improvement"], "submitted", "'Would rather + subject' triggers past subjunctive ('submitted') for present/future preference."),
        ("Hard", "Improve the bracketed phrase: 'Being a rainy Friday afternoon, [we postponed] the outdoor ceremony.'", ["It being a rainy Friday afternoon, we postponed", "Being a rainy Friday, the ceremony postponed", "Rainy Friday being, postponed we", "No improvement"], "It being a rainy Friday afternoon, we postponed", "Adding dummy 'It' resolves the dangling participle ('we' wasn't a rainy Friday!)."),
    ]
    si_specs[5] = ("Medium", "Improve the bracketed phrase: 'Every single member of the three panels [were given] a fresh rubric.'", ["was given", "have given", "are giving", "No improvement"], "was given", "'Every single member' is strictly singular -> 'was given'.")
    for d, s, opts, ans, exp in si_specs:
        items.append(_q("va_sa_si", "Sentence Arrangement and Completion", "Sentence Improvement", "sentence_correction", d, s, opts, ans, exp))

    # 5. Paragraph Completion (10 items -> 29+16+14+14+13+10 = 96 new!)
    pc_specs = [
        ("Easy", "Passage: Regular mock exams train stamina alongside technical knowledge. Students who never practice full-length timed sittings often feel fatigued halfway through real campus tests. By simulating authentic test windows weekly, candidates build steady concentration. Therefore, ________.", ["consistent timed simulations turn endurance into a decisive competitive advantage.", "students should cancel clocks indefinitely.", "mock tests should omit all hard topics.", "nobody needs sleep before finals."], "consistent timed simulations turn endurance into a decisive competitive advantage.", "Directly concludes the paragraph's endurance-building argument."),
        ("Easy", "Passage: Clean documentation saves new hires days of confusing guesswork. When project READMEs state exact environment steps clearly, onboarding velocity rises sharply without interrupting senior engineers endlessly. Thus, ________.", ["investing an hour in clear setup guides pays continuous dividends across every incoming cohort.", "teams should delete all Markdown files yearly.", "senior staff should refuse mentoring entirely.", "new hires prefer guessing secrets blindly."], "investing an hour in clear setup guides pays continuous dividends across every incoming cohort.", "Natural concluding takeaway about documentation ROI."),
        ("Medium", "Passage: Coastal mangroves absorb storm wave energy far more effectively than bare concrete embankments while sheltering juvenile fisheries. Yet unregulated shrimp clearing has stripped miles of natural shoreline. Replanting native mangrove belts consequently ________.", ["protects coastal towns against flooding while simultaneously reviving local fishery livelihoods.", "turns ocean water into fresh drinking milk.", "destroys natural coastlines permanently.", "requires pouring concrete over reefs."], "protects coastal towns against flooding while simultaneously reviving local fishery livelihoods.", "Synthesizes dual storm protection + fishery benefit."),
        ("Medium", "Passage: When dashboards silently hide API errors behind optimistic fake numbers, engineering flaws remain invisible until critical failure strikes. Honest error banners paired with retry controls instead build trust because users immediately know whether data is live or stale. Good interface design therefore ________.", ["treats transparent error states as an essential reliability feature rather than a cosmetic embarrassment.", "replaces failed fetches with random percentages.", "hides red warnings permanently.", "disables login screens offline."], "treats transparent error states as an essential reliability feature rather than a cosmetic embarrassment.", "Captures contrast between fake fallback vs honest state."),
        ("Medium", "Passage: High-frequency commuters care far less about headline top train speed than total door-to-door predictability. Shaving two minutes off express track speed means little if transfers require twenty-minute exposed waits. Urban transit upgrades should therefore prioritize ________.", ["seamless schedule coordination and minimal transfer wait times across lines.", "advertising supersonic track posters.", "closing feeder bus routes completely.", "raising ticket prices hourly."], "seamless schedule coordination and minimal transfer wait times across lines.", "Logically follows transfer-wait bottleneck reasoning."),
        ("Medium", "Passage: Separating student practice puzzles from formal faculty assessments safeguards both exploration and grading integrity. Students gain a stress-free sandbox for logical puzzles without risking GPA penalties, while faculty test analytics stay anchored purely on standardized curricula. This boundary ensures ________.", ["independent curiosity flourishes alongside trustworthy institutional evaluation.", "puzzles disappear from placement prep entirely.", "faculty grades depend on game badges.", "students avoid practicing logic."], "independent curiosity flourishes alongside trustworthy institutional evaluation.", "Directly summarizes the dual-benefit isolation model."),
        ("Hard", "Passage: Critics once argued open-source libraries lacked enterprise security because anyone could inspect source files. Decades of public audit proved the opposite: wide scrutiny exposes subtle flaws quickly while obscure proprietary binaries often harbor silent bugs for years. Hence, ________.", ["transparent peer review strengthens rather than weakens critical software defenses.", "closing source code removes every vulnerability.", "security depends strictly on hiding variable names.", "developers stop patching public repositories."], "transparent peer review strengthens rather than weakens critical software defenses.", "Captures 'Linus's Law' contrast developed in the text."),
        ("Hard", "Passage: Over-optimizing a single metric such as lines of code written invites gaming: verbose boilerplate balloons rapidly without advancing user value. Wise engineering leads therefore pair delivery velocity with defect rates and customer task completion. Balanced scorecards ________.", ["deter metric gaming while keeping teams aligned around real outcomes.", "reward duplicating identical functions daily.", "eliminate automated builds entirely.", "measure keyboard clicks per minute."], "deter metric gaming while keeping teams aligned around real outcomes.", "Synthesizes Goodhart's Law mitigation cleanly."),
        ("Hard", "Passage: While automation speeds repetitive classification dramatically, ambiguous edge cases still require human domain calibration. Teams treating machine outputs as infallible oracles inevitably ship subtle errors to users. Sustainable AI workflows instead ________.", ["pair high-speed model drafts with explicit confidence flags and human verification loops.", "eliminate domain experts permanently.", "hide confidence metadata completely.", "trust malformed JSON blindly."], "pair high-speed model drafts with explicit confidence flags and human verification loops.", "Natural synthesis advocating human-in-the-loop calibration."),
        ("Easy", "Passage: Reading comprehension tests measure precision under pressure rather than fast skimming alone. Jumping straight to answer choices before grasping paragraph structure frequently lures readers into plausible-sounding traps. Spending thirty seconds mapping each paragraph's main claim first ________.", ["pays back minutes saved and boosts accuracy across inference questions.", "guarantees failing the timer.", "erases options from screen.", "replaces vocabulary altogether."], "pays back minutes saved and boosts accuracy across inference questions.", "Encourages structured reading strategy."),
    ]
    for d, s, opts, ans, exp in pc_specs:
        items.append(_q("va_sa_pc", "Sentence Arrangement and Completion", "Paragraph Completion", "single_mcq", d, f"{s}\nWhich option best completes the passage?", opts, ans, exp))

    assert len(items) == 67, f"Expected 67 non-cloze Sentence Arrangement items, got {len(items)}"
    return items
