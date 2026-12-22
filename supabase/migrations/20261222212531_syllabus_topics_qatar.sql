-- Course topics from Qatar University's public course descriptions (collected 22 Dec 2026).
-- Short topic lists only, each with a link to the page it comes from; the descriptions are not copied.
-- They have no weeks or dates. A syllabus added by a student replaces them (syllabus_find returns it first).
-- One course per line: CODE | name | topic; topic; ...      A line starting with "@" sets the source page.
-- Safe to run again: existing lines are updated.
INSERT INTO public.course_syllabi (university, uni_key, label, keys, weeks, origin, source_url)
SELECT 'Qatar University', public.syllabus_uni_key('Qatar University'), code || ' ' || name,
       ARRAY(SELECT DISTINCT public.course_key(k) FROM unnest(ARRAY[code || ' ' || name, code, name]) k WHERE char_length(public.course_key(k)) >= 3),
       (SELECT jsonb_agg(jsonb_build_object('n', o, 'title', upper(left(btrim(t), 1)) || substr(btrim(t), 2)) ORDER BY o) FROM regexp_split_to_table(topics, ';') WITH ORDINALITY x(t, o)),
       'official', CASE WHEN src = 'catalogue' THEN 'https://mybanner.qu.edu.qa/PROD/bwckctlg.p_disp_course_detail?cat_term_in=202410&subj_code_in=' || split_part(code, ' ', 1) || '&crse_numb_in=' || split_part(code, ' ', 2) ELSE src END
FROM (
  SELECT btrim(split_part(l, '|', 1)) AS code, btrim(split_part(l, '|', 2)) AS name, btrim(split_part(l, '|', 3)) AS topics, src
  FROM (SELECT l, max(CASE WHEN l LIKE '@%' THEN substr(l, 2) END) OVER (PARTITION BY g) AS src
        FROM (SELECT l, ord, count(*) FILTER (WHERE l LIKE '@%') OVER (ORDER BY ord) AS g FROM regexp_split_to_table($t$
@https://www.qu.edu.qa/en-us/Colleges/ArtsSciences/departments/dell-home/english-major
ENGL 150 | Essay Writing I | formal writing; basic grammar; coherent paragraphs; writing models; essay genres
ENGL 151 | Advanced Reading Comprehension | authentic texts; summarizing; note-taking; criticizing texts; comparing registers
ENGL 153 | Essay Writing II | academic writing; critical analysis; library and database research; argumentative papers
ENGL 155 | Introduction to Language | origin and nature of language; structure of language; language in society; language learning; links to psychology and AI
ENGL 156 | Introduction to Literature I | literature up to 1660; canonical tradition; close analytical reading; key theoretical approaches; study skills
ENGL 157 | Introduction to Linguistics | phonology; morphology; syntax; semantics; sociolinguistics; historical linguistics
ENGL 158 | Introduction to Literature II | eighteenth century to present; canonical tradition; theoretical approaches; study skills
ENGL 208 | Literary Criticism | history of theorizing; Plato to present; schools of criticism; literary theory; applied criticism
ENGL 209 | Language and Society | language as social practice; region; sex; social level; cultural groupings
ENGL 216 | Phonetics and Phonology | phoneme theory; articulatory features; acoustic phonetics; allophonic variation; optimality theory
ENGL 220 | American Literature | American identity; Declaration of Independence; slavery; national identity; frontier; American gothic
ENGL 226 | History of the English Language | origins; sound change; spelling; syntax; Old, Middle and Modern English
ENGL 230 | Professional Writing | rhetorical concepts; business communications; formal letters; memos; proposals; resumes
ENGL 234 | Language and Gender | gender differences in linguistic forms; nonverbal communication; conversational patterns; sociolinguistics; anthropology
ENGL 301 | Syntax | sentence structure analysis; phrase structure rules; transformational rules; cognitive capacity
ENGL 302 | Comparative Literature | comparing two or more literatures; cultural, linguistic and national origin; critical theory; Arabic literature
ENGL 303 | Sociolinguistics | language in social context; linguistic variation; politeness; social identity; language contact
ENGL 304 | Shakespeare | close analysis of language; kinship; revenge; moral redemption; tyranny
ENGL 305 | First Language Acquisition | language acquisition processes; Arabic as first language; Qatari Arabic; English as first language
ENGL 307 | Psycholinguistics | language and mind; language processing; innateness; language breakdown; mental models
ENGL 309 | Second Language Acquisition | theoretical background; empirical background; SLA framework; foreign language acquisition
ENGL 319 | Semantics | context; reference; semantics and grammar; utterance meaning; semantics and logic
ENGL 324 | Victorian Literature | industrial revolution; urbanization; political reform; rise of the middle class; scientific progress
ENGL 326 | Poetry | poetic terms; poetry in England, Ireland and America; poetic genres; socio-historical contexts
ENGL 327 | Discourse Analysis | spoken and written language use; storytelling; conversation; courtroom; doctor-patient interaction
ENGL 328 | Drama | Greek tragedy; Aristotle's Poetics; evolution of English drama; man vs. fate; man vs. society
ENGL 330 | The Short Story | genre history; close reading; prose critique; literary elements; analytical essays
ENGL 332 | The Novel | plot; characterization; narrative perspective; historical and cultural contexts; moral questions
ENGL 393 | Twentieth-Century Literature | magical realism; social and ideological function; postcolonialism; postmodernism
ENGL 400 | Women's Literature | representations of women; historical and cultural contexts; giving voice; gender relations; discrimination
ENGL 401 | Speech Sciences | speech production; hearing; speech perception; anatomy and physiology of speech; basic statistics
ENGL 403 | Field Methods | linguistic fieldwork; data archiving; elicitation; working with a language consultant; non-Western language
ENGL 404 | Modernism | modernist poetry and prose; challenge to literary form; international perspective; twentieth century
ENGL 406 | Post-Modernism | postmodernism and its critics; novels and films; metafiction; parody; pastiche; collage
ENGL 408 | Post-Colonial Literature | definition of the field; historical development; from history to geography; power and hegemony; representation
ENGL 424 | Modern Drama | late 19th and 20th century plays; European drama; breakdown of traditions; disillusionment
ENGL 426 | Children's Literature | picture-books; fairy tales; folklore; nursery rhyme; psychology of child development
@https://www.qu.edu.qa/en-us/Colleges/ArtsSciences/departments/msp/programs/bsc-stat
STAT 101 | Statistics I | sampling methods; descriptive statistics; basic probability; confidence intervals; testing hypotheses
STAT 102 | Statistics II | chi-square procedures; contingency tables; completely randomized design; simple regression; nonparametric statistics
STAT 151 | Introduction to Applied Statistics | descriptive statistics; inferential statistics; bio-data; critical thinking; interpreting results
STAT 211 | Introduction to Probability | sample spaces; conditional probability; random variables; probability distributions; bivariate random variables
STAT 221 | Mathematical Statistics I | multinomial distributions; order statistics; sampling distributions; limit theorems; central limit theorem
STAT 231 | Applied Regression Analysis | linear regression; residual analysis; multiple regression; multicollinearity; outliers
STAT 241 | Biostatistics | medical sampling; survival analysis; cross tabulation; logistic regression; sample size determination
STAT 242 | Demography | demographic rates; life tables; mortality rates; fertility and reproduction; Lexis diagram
STAT 312 | Stochastic Processes | Markov chains; random walks; branching processes; queuing systems; Brownian motion
STAT 322 | Mathematical Statistics II | sufficiency; point estimation; maximum likelihood method; Neyman-Pearson lemma; likelihood ratio test
STAT 332 | Experimental Design | completely randomized designs; Latin square designs; factorial experiments; split plot; analysis of covariance
STAT 333 | Time Series | time series regression; smoothing techniques; Box-Jenkins methodology; forecasting
STAT 334 | Generalized Linear Models | exponential family; deviance statistic; binary logistic regression; Poisson regression; residual checks
STAT 341 | Actuarial Statistics I | actuarial models; deductibles; policy limits; aggregate loss models; ruin models
STAT 343 | Applied Survival Analysis | censored data; hazard function; product-limit estimator; parametric survival distributions; Cox proportional hazards
STAT 344 | Quality Control | control charts; histogram analysis; process capability; acceptance sampling plans; process reliability
STAT 361 | Sampling Methods | questionnaire design; stratified and cluster sampling; systematic sampling; sample size determination; non-sampling errors
STAT 371 | Statistical Packages | SPSS; Minitab; R; SAS; data entry; package comparison
STAT 372 | Statistical Simulation | random variable generation; bootstrapping; variance reduction; queuing models; model validation
STAT 381 | Categorical Data Analysis | contingency tables; measures of association; probit and logistic models; loglinear models; exact methods
STAT 382 | Non-parametric Statistics | non-parametric methods; goodness of fit tests; tests for trends; analysis of ranked data; Pitman efficiency
STAT 442 | Actuarial Statistics II | empirical models; kernel density estimators; model selection; credibility theory; simulation of actuarial models
STAT 445 | Reliability and Life Testing | component and system reliability; Kaplan-Meier and Nelson estimators; Weibull distributions; accelerated life testing; stress-strength models
STAT 481 | Multivariate Analysis | multivariate distributions; Mahalanobis distance; Hotelling's T2; discriminant analysis; canonical correlation analysis
STAT 482 | Bayesian Statistics | prior and posterior distributions; conjugate priors; Jeffreys rule; Gibbs sampler; highest posterior density intervals
@https://www.qu.edu.qa/en-us/Colleges/ArtsSciences/departments/dept-chemistry/chemistry-program
CHEM 101 | General Chemistry (I) | atomic and molecular theory; chemical reactivity; quantitative methods; aqueous reactions; thermochemistry; chemical bonding
CHEM 102 | General Chemistry (II) | states of matter; properties of solutions; reaction rates; chemical equilibrium; acid-base chemistry; electrochemistry
CHEM 103 | Experimental General Chemistry (I) | laboratory safety; measurement techniques; volumetric analysis; thermochemistry; inorganic synthesis; spectrophotometric analysis
CHEM 104 | Experimental General Chemistry (II) | automated data acquisition; acid neutralization; gas laws; water hardness; chemical kinetics; Nernst equation
CHEM 211 | Organic Chemistry (I) | aliphatic hydrocarbons; stereoisomerism; aromatic hydrocarbons; alkyl halides; recrystallization; distillation
CHEM 212 | Organic Chemistry (II) | functional groups; phenols and ethers; carboxylic acids; infrared spectroscopy; mass spectrometry; NMR spectroscopy
CHEM 213 | Experimental Organic Chemistry | esterification; aldol condensation; Sandmeyer reaction; diazotization; reaction mechanisms; NMR, IR and MS identification
CHEM 221 | Inorganic Chemistry (I) | atomic structure; bonding theories; VSEPR; oxidation and reduction; symmetry point groups; coordination chemistry
CHEM 222 | Experimental Inorganic Chemistry | metal complex synthesis; Schlenk line; UV-Vis; IR; multinuclear NMR; cyclic voltammetry
CHEM 231 | Analytical Chemistry (I) | gravimetric analysis; statistical evaluation of data; volumetric titration; spectrophotometry; electrochemistry; separation methods
CHEM 234 | Experimental Analytical Chemistry | precision and accuracy; acid-base and redox titrations; gas chromatography; spectrophotometry; reproducibility
CHEM 241 | Physical Chemistry (I) | chemical thermodynamics; energy and entropy; chemical equilibria; phase equilibria; electrochemistry; computational methods
CHEM 242 | Experimental Physical Chemistry (I) | solution density; viscosity; molar mass; calorimetry; error analysis; thermal gravimetric analysis
CHEM 311 | Organic Chemistry (III) | polynuclear aromatic hydrocarbons; dyes; azo dyes; heterocyclic chemistry; furan; pyridine
CHEM 312 | Organic Chemistry (IV) | cyclic aliphatic compounds; aldol and Claisen condensations; Wittig reaction; conjugate addition; molecular orbital theory; polymerization
CHEM 315 | Environmental Chemistry | chemical contaminants; atmospheric chemistry; greenhouse effect; ozone layer; aquatic chemistry; water pollution
CHEM 321 | Inorganic Chemistry (II) | main group elements; transition metals; periodic trends; d-block electronic structure; complexes
CHEM 322 | Inorganic Chemistry (III) | ligand substitution; redox reactions; organometallic compounds; f-block elements; electronic spectra; metal-metal bonded systems
CHEM 331 | Analytical Chemistry (II) | atomic spectroscopy; mass spectrometry; chromatography; potentiometric methods; cyclic voltammetry; polarography
CHEM 341 | Physical Chemistry (II) | chemical kinetics; collision theory; photochemical reactions; electrolysis; adsorption isotherms; catalysis
CHEM 342 | Physical Chemistry (III) | computational chemistry; quantum mechanical treatments; molecular structures; properties of solids; drug design; transition states
CHEM 351 | Basic Biochemistry | biomolecules; enzyme catalysis; membrane structure; genetic information flow; glycolysis; citric acid cycle
CHEM 352 | Experimental Biochemistry | spectrophotometry; chromatography; centrifugation; electrophoresis; biomolecule separation; enzyme-catalyzed reactions
CHEM 375 | Industrial Chemistry (I) | energy production; sulfuric acid; ammonia industry; fertilizers; petrochemicals; industrial environmental impact
CHEM 391 | Advanced Biochemistry | DNA replication; transcription and translation; recombinant DNA; DNA sequencing; cellular signaling; gene cloning
CHEM 442 | Experimental Physical Chemistry (II) | catalytic decomposition of H2O2; ester hydrolysis; methylene blue reduction; cyclic voltammetry; adsorption isotherms; fluorimetry
GEOL 101 | Principles of Geology | origin and evolution of Earth; Earth's layers; crustal components; plate tectonics; historical geology; geology of Qatar
GEOL 201 | Crystallography & Mineralogy | crystal symmetry; stereographic projection; crystal chemistry; mineral classification; polarizing microscope; optical properties
GEOL 211 | Paleontology | invertebrate fossils; brachiopoda; mollusca; echinodermata; trilobita
GEOL 212 | Stratigraphy | stratigraphic units; lithostratigraphic correlation; chronostratigraphy; biostratigraphy; magnetostratigraphy
GEOL 224 | Micropaleontology | microfossils; foraminifera; ostracoda; pollen and spores; dinoflagellates; sample preparation
GEOL 303 | Sedimentology | sedimentary cycles; clastic rocks; carbonate rocks; evaporites; depositional environments; sedimentary basins
GEOL 321 | Structural Geology | folds; joints; faults; cleavage and schistosity; plastic deformation; impact structures
GEOL 322 | Surveying & Field Geology | field observations; plane surveying; compass and clinometers; geologic mapping; sample collection; structure identification
GEOL 332 | Principles of Geophysics | seismic method; gravity method; magnetic method; electrical methods; physical properties of rocks; plate tectonics evidence
GEOL 352 | Applied Geophysics | 2D seismic survey; seismic reflection sections; gravity interpretation; resistivity; well logging; case studies
GEOL 353 | Seismic Exploration | 3D seismic survey; seismic stratigraphy; basin analysis; processing and interpretation; case studies
GEOL 401 | Geochemistry | earth spheres; meteorites; element distribution; igneous, metamorphic and sedimentary geochemistry; environmental geochemistry
GEOL 403 | Economic Geology | ore classification; metallogenic provinces; exploration techniques; mineral wealth
GEOL 411 | Geology of the Arabian Peninsula and Qatar | geology of Saudi Arabia, Qatar and Oman; structural elements; stratigraphic nomenclature; mineral and petroleum resources
GEOL 421 | Photogeology & Remote Sensing | electromagnetic radiation; aerial photography; photogrammetry; stereoscopy; photo-interpretation
GEOL 432 | Petroleum Geology | petroleum properties; oil generation and migration; reservoirs; traps and seals; reserve estimation
GEOL 433 | Carbonate and Evaporites Deposits | carbonate components; microfacies; diagenesis; dolomitization; evaporites; Arabian Gulf sabkhas
GEOL 434 | Hydrogeology | runoff and streamflow; groundwater flow; water chemistry; groundwater contamination; groundwater management
GEOL 445 | Remote Sensing Applications | aerial image acquisition; electromagnetic spectrum; spectral properties; airphoto geometry; mapping
GEOL 446 | Geomorphology | chemical and physical weathering; mass movement; fluvial processes; glaciers; karst; coastal landforms
GEOL 462 | Subsurface Geology | geophysical exploration; well logs; subsurface maps; core and cutting description; resource extraction
GEOL 464 | Applied Hydrogeology | hydrologic modeling; synthetic streamflows; runoff simulation; frequency analysis; probability and statistics
GEOL 472 | Geological Data Analysis | sampling methods; normal distribution; cluster analysis; factor analysis; multivariate analysis; non-parametric statistics
@https://www.qu.edu.qa/en-us/Colleges/business/PublishingImages/New%20study%20Plans%208.6.2026/Fall%202019%20Study%20Plan-English%20V3%20(Update0-%20May%202025)%2021-5-2026.pdf
ACCT 110 | Financial Accounting | accounting concepts; GAAP; recording and classifying; financial statements; analyzing and communicating information
ACCT 116 | Managerial Accounting | cost terms; cost behavior; cost-volume-profit analysis; variable costing; budgeting; relevant costs
ACCT 221 | Intermediate Accounting I | financial reporting standards; financial statements; asset measurement; income determination
ACCT 222 | Intermediate Accounting II | liabilities; equity accounts; financial reporting; GAAP
ACCT 331 | Cost and Management Accounting | cost accumulation; cost assignment; budgeting; decision evaluation
ACCT 333 | Auditing I | audit attestation; quality control standards; audit evidence; risk assessment; audit reports
ACCT 411 | Government Accounting | fund accounting; state budget; budget preparation timetable; not-for-profit accounting
ACCT 413 | Auditing II | test of controls; substantive testing; statistical sampling; audit reports
ACCT 418 | Advanced Accounting | business combinations; consolidated statements; foreign exchange translation; partnership accounting
ACCT 419 | Internal Audit I | internal audit standards; corporate governance; fraud risk; audit engagements
ACCT 420 | Tax and Zakat Accounting | Qatar taxation; zakat principles; international taxation; corporate tax calculation
ACCT 421 | Accounting Information Systems | system design; flowcharts; computer applications; information system relationships
ACCT 424 | International Accounting | international transactions; accounting harmonization; IAS; international auditing
ACCT 428 | Financial Statements Analysis | trend analysis; ratio analysis; vertical and horizontal analysis; cash flow analysis
ECON 111 | Principles of Microeconomics | supply and demand; market equilibrium; elasticity; consumer choice; market structures
ECON 112 | Principles of Macroeconomics | circular flow of income; national accounts; aggregate spending; income determination; international linkages
ECON 211 | Intermediate Microeconomics | consumer choice theory; income and substitution effects; oligopoly; resource allocation
ECON 212 | Intermediate Macroeconomics | consumption hypotheses; investment; IS/LM model; labor markets; balance of payments
ECON 214 | Monetary Policy | evolution of money; central bank; interest rates; money demand; inflation
ECON 311 | Econometrics | least-squares estimators; regression models; dummy variables; heteroskedasticity; autocorrelation
ECON 451 | Economic Development | developing countries; development indicators; development theories; sustainable growth
ECON 452 | Industrial Economics | market structure; pricing strategy; game theory; vertical integration; industrial policy
ECON 453 | International Economics | comparative advantage; tariffs; trade protection; international payments; monetary reform
ECON 454 | Economics of Energy | oil demand and supply; oil prices; OPEC; natural gas; coal
ECON 472 | Managerial Economics | market structures; cost analysis; pricing practices; capital budgeting; risk analysis
MATH 221 | Business Mathematics II | optimization; partial derivatives; integration; difference equations; mathematics of finance
STAT 220 | Business Statistics I | descriptive statistics; probability distributions; sampling; estimation; simple linear regression
STAT 222 | Business Statistics II | multiple regression; time series; nonparametric statistics; forecasting; factor analysis
FINA 201 | Principles of Finance | financial analysis; time value of money; risk and return; bond and stock valuation; capital budgeting
FINA 300 | Entrepreneurial Finance | new venture financing; equity finance; bank finance; financial planning; investment evaluation
FINA 301 | Corporate Finance | capital budgeting; capital structure; dividend policy; mergers and acquisitions
FINA 302 | Investments | risk and return; asset pricing models; portfolio choice; security valuation
FINA 303 | Financial Markets and Institutions | commercial banking; money and capital markets; monetary policy; international financial system
FINA 304 | International Finance | foreign exchange; international stock valuation; foreign investment analysis; risk management
FINA 401 | Portfolio Management | diversification; portfolio theory; bond selection; derivatives risk management; performance evaluation
FINA 402 | Personal Finance | investment types; retirement planning; budgeting; credit; savings
FINA 403 | Insurance and Risk Management | risk theory; life insurance; property and liability insurance; insurers
FINA 404 | Islamic Banking and Finance | Islamic economics; Islamic banks; profit-loss sharing; Islamic financial instruments
FINA 405 | Financial Derivatives | options and futures; pricing; swap agreements; exotic options
FINA 406 | Management of Financial Intermediaries | asset/liability management; liquidity risk; credit risk; interest rate risk; regulation
FINA 408 | Introduction to Fintech | blockchain; cryptocurrencies; digital payments; crowdfunding; wealth management
FINA 410 | Financing for Entrepreneurial Ventures | venture capital; sources of financing; cost of capital; real options; game theory
FINA 420 | Real Estate Finance | real estate valuation; investment decisions; income properties; financial viability
FINA 425 | Financial Modeling | scenario analysis; Monte Carlo simulation; portfolio optimization; sensitivity analysis; risk analysis
MAGT 100 | Introduction to Business | business objectives; business context; organizational structure; strategic objectives
MAGT 101 | Principles of Management | management functions; planning; organizing; directing; controlling
MAGT 201 | Entrepreneurial and Innovation Mindset | entrepreneurial mindset; opportunity recognition; innovation; technology; business models
MAGT 301 | Organizational Behavior | perception; learning; attitudes; motivation; leadership
MAGT 302 | Human Resource Management | manpower planning; recruitment and selection; performance appraisal; training; wages
MAGT 303 | Entrepreneurship & Small Business Management | opportunity identification; business plans; launch decisions; risk capital
MAGT 304 | Production and Operations Management | production systems; forecasting; production planning; quality control
MAGT 305 | Comparative Management | cultural differences; comparative management; socioeconomic variables; local and international management
MAGT 306 | International Business | cross-border management; international trade theories; cultural environments; international firm functions
MAGT 328 | Business Planning for Entrepreneurs | idea conception; business planning; market research; start-up; growth venture
MAGT 329 | Building and Sustaining Successful Entrepreneurships | strategy; innovation; management tools; sustaining enterprises
MAGT 330 | Innovation Management | product innovation; process innovation; business model innovation; technology
MAGT 331 | Sustainable Business Management | sustainability; governance; risk management; supply chain management
MAGT 333 | Business Model Innovation | business model analysis; business model design; strategy; organization design
MAGT 401 | Quantitative Methods for Decision Making | decision theory; linear programming; queuing theory; inventory analysis; PERT and CPM
MAGT 402 | Organization Theory | organization theories; organizational structure; decision-making; organizational culture
MAGT 403 | E-Business | e-commerce; internet market research; electronic payment systems; intranet and extranet; e-business strategy
MAGT 404 | Project Management | project life cycle; project planning; managing projects; cost, quality and time; responsibility assignment; progress review
MAGT 405 | Strategic Management | corporate vision; environmental scanning; strategy formulation; strategy implementation and control; strategic evaluation
MAGT 406 | Total Quality Management | quality in enterprise operations; customer emphasis; teamwork and creative leadership; quality control; total quality tools; TQM obstacles
MAGT 410 | Contemporary Issues in Entrepreneurship and Innovation | digital transformation; social entrepreneurship; family business; platform business; corporate entrepreneurship
MIST 201 | Introduction to Management Information Systems | information systems concepts; electronic commerce; competitive advantage; enterprise resource planning; IT in business processes
MIST 310 | Systems Analysis and Design | system requirements analysis; object-oriented methodologies; context and data flow diagrams; use cases; class diagrams; test plans
MIST 320 | Data and Information Management | database development; database administration; knowledge management; data management systems
MIST 330 | IT Infrastructure and Enterprise Architecture | technology infrastructure components; enterprise architectures; information and systems security; security risk management
MIST 331 | Enterprise Systems | enterprise system structure; integrated business processes; decision making; critical success factors; working with an enterprise system
MIST 360 | IS Strategy, Management, and Acquisition | IS infrastructure assessment; emerging technologies; strategic alignment; acquisition and staffing; cost-benefit analysis; risk assessment
MIST 420 | Business Intelligence | decision making principles; BI systems; BI skills; working with BI applications
MIST 440 | Applications Development | application design; programming skills; program development; data structures; event-driven programming; interfaces
MIST 443 | Internet Applications Development | Internet and World Wide Web; website development; marketing products online; project management tools; simulated online business
MIST 450 | IT Governance and Security | information security framework; risk analysis; protection scope; legal requirements; organizational objectives
MIST 460 | Information Systems Project Management | generic PM methods; Agile methods; Extreme Programming; CMMI; ISO/IEC and IEEE standards
MAKT 101 | Principles of Marketing | definition of marketing; marketing concept evolution; consumer behavior; market research; market segmentation
MAKT 300 | Marketing Research | research methodologies; research design; data collection and analysis; case study; computer applications
MAKT 301 | Consumer Behavior | consumer motivation; information processing; attitudes; group influences; consumption decisions; link to marketing strategy
MAKT 303 | International Marketing | international market opportunities; international policies; adapting marketing strategies; international environment
MAKT 305 | Integrated Marketing Communications | IMC planning and measurement; communication theories; advertising and public relations; sales promotions; social media platforms
MAKT 306 | Digital Marketing | move to the Internet; interactive marketing; consumer and business-to-business firms; e-marketing
MAKT 308 | Sustainable Marketing | environmental, economic and social sustainability; sustainable business models; product design; value chains; sustainable value propositions
MAKT 310 | Social Media Marketing | brand awareness; brand loyalty; social media campaigns; audience targeting; community management; analytics
MAKT 402 | Sales Management | sales manager role; sales force selection; supervision; compensation and motivation; sales coordination
MAKT 404 | Services Marketing | service environment; services marketing mix; service quality; service recovery; relationship marketing
MAKT 406 | Business to Business Marketing | organizational buying behavior; relationship marketing; consumer and B2B differences
MAKT 407 | Brand Management | brand identity; brand relationships; brand growth; brand performance; strategic brand decisions
MAKT 409 | Digital Strategy and Planning | digital marketing strategy; search engine optimization; content marketing; email marketing; data-driven insights
MAKT 410 | Strategic Marketing | profit goals; market and product portfolio; market segmentation; positioning strategies; strategic marketing planning
@catalogue
CMPS 151 | Programming Concepts | problem solving; pseudo-code; flowcharts; variables; loops; functions
CMPS 205 | Discrete Structures for Computing | logic; proof; Boolean algebra; set theory; relations and functions; induction
CMPS 251 | Object-Oriented Programming | abstraction; encapsulation; composition; inheritance; polymorphism; interfaces
CMPS 303 | Data Structures | linked lists; stacks; queues; hash tables; trees; graphs
CMPS 310 | Software Engineering | cost-effective engineering; requirements specification; software design and modeling; implementation and testing; software project management
CMPS 323 | Design and Analysis of Algorithms | sorting; searching; greedy methods; divide-and-conquer; dynamic programming; complexity
CMPS 350 | Web Development Fundamentals | web applications; HTML; scripting languages; client-side programming; server-side programming
CMPS 351 | Fundamentals of Database Systems | database concepts; data modeling; relational database design; normalization; SQL; database security
CMPS 405 | Operating Systems | concurrency; process management; process synchronization; deadlock; scheduling algorithms; memory management
CMPE 263 | Computer Architecture and Organization I | data representation; CPU design; assembly language; addressing modes; main and cache memory; parallel architectures
MATH 101 | Calculus I | limits; continuity; differentiation; applications of derivatives; integration; inverse functions; transcendental functions
$t$, '\n') WITH ORDINALITY r(l, ord) WHERE btrim(l) <> '') a) b
  WHERE l NOT LIKE '@%') c
ON CONFLICT (uni_key, label) WHERE origin = 'official'
DO UPDATE SET keys = excluded.keys, weeks = excluded.weeks, source_url = excluded.source_url, updated_at = now();
