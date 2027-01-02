// Templates for the home, publications, research, tutorials and contact pages.
// Papers come from data/research, tutorials from data/tutorials/tutorials.json,
// positions, awards, talks and service from data/profile.json.

const topics = [
    { key: "birefringence", label: "Cosmic birefringence", test: /birefringence/i },
    { key: "lensing", label: "Lensing and delensing", test: /lens/i },
    { key: "bmodes", label: "Inflation and B‑modes", test: /inflation|B\$?-mode|gravitational waves/i },
    { key: "ml", label: "Machine learning", test: /neural|machine learning|deep learning/i },
    { key: "calibration", label: "Calibration", test: /calibration|bandpass/i }
];
const otherTopic = { key: "other", label: "Surveys and cosmology" };

const paperTopics = (paper) => {
    const found = topics.filter((topic) => topic.test.test(paper.title)).map((topic) => topic.key);
    return found.length ? found : [otherTopic.key];
};

const paperYear = (paper) => Number((String(paper.date).match(/\d{4}/) || String(paper.published).match(/\d{4}/) || [0])[0]);

// Long author lists are already cut short in generated.json and end in "et al."
const isMe = (name) => /Lonappan/.test(name);
const isFirstAuthor = (paper) => isMe(paper.authors[0] || "");
const shortAuthors = (authors) => (authors.length <= 6 ? authors : [...authors.slice(0, 3), "et al."]);

const firstSentences = (text) => `${text.split(". ").slice(0, 2).join(". ").replace(/\.$/, "").replace(/--/g, "–")}.`;

const createSitePages = ({ papers, about, person, profile, contacts, tutorials, news, escapeHtml, escapeAttribute, renderLatexText, plainText, pictureMarkup, iconSvg, codeMarkup, figureMarkup, paperId, paperSearchText }) => {
    const ext = "target=\"_blank\" rel=\"noopener noreferrer\"";
    const link = (href, label, className = "") => (href ? `<a${className ? ` class="${className}"` : ""} href="${escapeAttribute(href)}" ${ext}>${escapeHtml(label)}</a>` : "");
    const byId = new Map(papers.map((paper) => [paper.arxivId, paper]));
    const cite = (id, text) => (byId.has(id) ? link(byId.get(id).arxivUrl, text) : "");

    const authorList = (authors) => authors.map((name) => (isMe(name) ? `<strong>${escapeHtml(name)}</strong>` : escapeHtml(name))).join(", ").replace(/, et al\.$/, " et al.");

    const paperLinks = (paper) => [
        link(paper.arxivUrl, "arXiv"),
        link(paper.pdfUrl, "PDF"),
        link(paper.doiUrl, "DOI"),
        paper.code && paper.code[0] ? link(paper.code[0].url, "Code") : "",
        Number.isInteger(paper.citationCount) && paper.citationCount >= 0 && paper.citationSource
            ? link(paper.citationSource, `INSPIRE citations: ${paper.citationCount}`) : ""
    ].join("");

    // ---- Map of papers: one line per topic, one column per year ----
    const years = papers.map(paperYear).filter(Boolean);
    const firstYear = Math.min(...years);
    const columns = Array.from({ length: Math.max(...years) - firstYear + 1 }, (_, index) => firstYear + index);
    const lanes = [...topics, otherTopic].filter((topic) => papers.some((paper) => paperTopics(paper).includes(topic.key)));

    const paperMap = ({ filter }) => `
            <div class="map" data-map style="--years:${columns.length}">
                ${lanes.map((lane) => `<div class="lane">
                    ${filter ? `<button type="button" class="lane-name" data-lane="${lane.key}" aria-pressed="false">${escapeHtml(lane.label)}</button>` : `<span class="lane-name">${escapeHtml(lane.label)}</span>`}
                    <div class="lane-line">${columns.map((year) => `<div>${papers.filter((paper) => paperYear(paper) === year && paperTopics(paper).includes(lane.key)).reverse().map((paper) => `<button type="button" class="spot" data-paper-id="${escapeAttribute(paper.arxivId)}" aria-label="${escapeAttribute(`${plainText(paper.title)}, ${year}`)}"></button>`).join("")}</div>`).join("")}</div>
                </div>`).join("")}
                <div class="lane lane-years" aria-hidden="true"><span class="lane-name"></span><div class="lane-line">${columns.map((year) => `<div><span class="full">${year}</span><span class="short">’${String(year).slice(2)}</span></div>`).join("")}</div></div>
            </div>`;

    const paperDetails = papers.map((paper, index) => {
        const figure = paper.figures && paper.figures[0];
        return `
                <article data-detail="${escapeAttribute(paper.arxivId)}"${index ? " hidden" : ""}${figure ? "" : " class=\"no-figure\""}>
                    <div>
                        <p class="detail-meta">${index === 0 ? "Latest paper. " : ""}${escapeHtml([paper.venue || "arXiv", paper.date].filter(Boolean).join(", "))}${isFirstAuthor(paper) ? ". First author" : ""}</p>
                        <h3>${renderLatexText(paper.title)}</h3>
                        ${paper.authors.length ? `<p class="authors">${authorList(shortAuthors(paper.authors))}</p>` : ""}
                        <p>${renderLatexText(firstSentences(paper.description))}</p>
                        <p class="links">${paperLinks(paper)}</p>
                    </div>
                    ${figure ? `<figure>${pictureMarkup({ src: figure.src, alt: figure.alt || paper.title })}</figure>` : ""}
                </article>`;
    }).join("");

    // ---- Tutorials: each one is a line with its chapters as stops ----
    const chapterName = (chapter) => {
        const label = chapter.label.replace(/^\d+\.\s*/, "");
        return label === "Home" ? "Start here" : label;
    };
    const tutorialLines = tutorials.map((tutorial) => `
                <article class="tutorial">
                    <div class="tutorial-head">
                        <h3><a href="${escapeAttribute(tutorial.href)}">${escapeHtml(tutorial.title)}</a></h3>
                        <p>${escapeHtml(tutorial.summary)}</p>
                        <p class="links">
                            <a href="${escapeAttribute(tutorial.href)}">Open</a>
                            ${tutorial.notebook ? `<a href="${escapeAttribute(tutorial.notebook)}" download>Notebook</a>` : ""}
                            ${tutorial.pdf ? `<a href="${escapeAttribute(tutorial.pdf)}">PDF</a>` : ""}
                        </p>
                    </div>
                    <ol class="track" data-track style="--stops:${tutorial.chapters.length}">
                        ${tutorial.chapters.map((chapter) => `<li><a href="${escapeAttribute(chapter.pathName)}">${escapeHtml(chapterName(chapter))}</a></li>`).join("")}
                    </ol>
                </article>`).join("");

    const stats = `
                <dl class="stats">
                    ${profile.scholarStats.map((stat) => `<div><dt>${escapeHtml(stat.label)}</dt><dd>${escapeHtml(stat.value)}</dd></div>`).join("")}
                </dl>
                <p class="stats-date">${link(profile.scholarUrl, "Google Scholar")}, ${escapeHtml(profile.statsUpdated)}</p>`;

    const contactBand = `
        <section class="contact-band" aria-labelledby="contact-title">
            <h2 id="contact-title">Get in touch</h2>
            <p>Seminar invitations, collaboration ideas and research questions are welcome.</p>
            <ul>
                ${contacts.map((contact) => `<li><a href="${escapeAttribute(contact.href)}"${contact.kind === "email" ? "" : ` ${ext}`}>${iconSvg(contact.kind)}<span>${escapeHtml(contact.label)}<strong>${escapeHtml(contact.value)}</strong></span></a></li>`).join("")}
            </ul>
        </section>`;

    const steps = [
        {
            title: "Light sets out",
            text: "About 380,000 years after the Big Bang, the universe turns transparent. The light released then carries a faint polarization pattern.",
            link: cite("2203.02495", "Measuring B-modes with POLARBEAR")
        },
        {
            title: "Matter bends it",
            text: "Gravity from everything along the way deflects the light and distorts the pattern. Delensing estimates that distortion and removes it.",
            link: cite("2312.05194", "Delensing for LiteBIRD")
        },
        {
            title: "New physics may turn it",
            text: "If physics tells left from right, the polarization can rotate as it travels. That rotation is called cosmic birefringence.",
            link: cite("2504.13154", "Limits on anisotropic birefringence")
        },
        {
            title: "The telescope adds a twist",
            text: "A detector set at a slightly wrong angle looks just like birefringence. Telling the two apart is a calibration problem.",
            link: cite("2612.13768", "How calibration changes the answer")
        }
    ];

    // ---- Positions, oldest to newest ----
    const career = `<ol class="career" style="--stops:${person.career.length}" aria-label="Positions">
                ${person.career.map((stop) => `<li><span>${escapeHtml(stop.when)}</span><strong>${escapeHtml(stop.what)}</strong><span>${escapeHtml(stop.where)}</span></li>`).join("")}
            </ol>`;

    const software = papers.flatMap((paper) => (paper.code || []).map((code) => ({ ...code, paper })));
    const research = `
        <section class="page-head" aria-labelledby="page-title">
            <div>
                <h1 id="page-title">Research</h1>
                <p>I develop the methods that turn faint patterns in the microwave sky into tests of fundamental physics, and carry them through to real data.</p>
            </div>
            <p class="head-cv"><a class="button" href="/assets/files/Anto.pdf">Read my CV</a></p>
        </section>
        <section class="themes" aria-label="Research themes">
            ${person.themes.map((theme) => `<article>
                <h2>${escapeHtml(theme.title)}</h2>
                <p>${escapeHtml(theme.text)}</p>
                <ul>${theme.papers.filter((id) => byId.has(id)).map((id) => `<li><a href="/publications/#${escapeAttribute(paperId(id))}">${renderLatexText(byId.get(id).title)}</a></li>`).join("")}</ul>
            </article>`).join("")}
        </section>
        <section class="path" aria-labelledby="path-title">
            <h2 id="path-title">How I got here</h2>
            <div>
                <p>${escapeHtml(about.section3)}</p>
                <p>${escapeHtml(about.section4)}</p>
            </div>
            ${career}
        </section>
        <section class="record" aria-label="Awards, talks and service">
            ${person.record.map((group) => `<div>
                <h2>${escapeHtml(group.title)}</h2>
                <ul>${group.items.map((item) => `<li><strong>${escapeHtml(item.text)}</strong>${item.note ? `<span>${escapeHtml(item.note)}</span>` : ""}</li>`).join("")}</ul>
            </div>`).join("")}
        </section>
        <section class="software" aria-labelledby="software-title">
            <h2 id="software-title">Public code</h2>
            <ul>
                ${software.map((code) => `<li><a href="${escapeAttribute(code.url)}" ${ext}>${escapeHtml(code.label)}</a><p>${escapeHtml(code.description || "")}</p></li>`).join("")}
            </ul>
        </section>
${contactBand}`;

    const contact = `
        <section class="page-head" aria-labelledby="page-title">
            <div>
                <h1 id="page-title">Contact</h1>
                <p>${escapeHtml(person.role)}</p>
            </div>
        </section>
${contactBand}`;

    const storyLink = (id, label) => byId.has(id)
        ? `<a href="/publications/#${escapeAttribute(paperId(id))}">${escapeHtml(label)}</a>` : "";
    const researchExplorer = `
        <section class="research-explorer" id="research-explorer" aria-labelledby="explorer-title">
            <div class="explorer-intro">
                <p class="explorer-kicker">A field guide to my research</p>
                <h2 id="explorer-title">Searching for new physics in the oldest light</h2>
                <p>Explore three challenges behind my work: separating cosmic rotation from calibration, removing lensing, and reading faint signals directly from sky maps. The illustrations are simulated and exaggerated to make the ideas visible.</p>
            </div>
            <div class="explorer-tabs" role="tablist" aria-label="Research stories">
                <button type="button" role="tab" id="explorer-tab-calibration" aria-controls="explorer-panel-calibration" aria-selected="true" tabindex="0" data-explorer-tab="calibration"><span>01</span> Rotation or calibration?</button>
                <button type="button" role="tab" id="explorer-tab-delensing" aria-controls="explorer-panel-delensing" aria-selected="false" tabindex="-1" data-explorer-tab="delensing"><span>02</span> Remove the blur</button>
                <button type="button" role="tab" id="explorer-tab-maps" aria-controls="explorer-panel-maps" aria-selected="false" tabindex="-1" data-explorer-tab="maps"><span>03</span> Read the whole map</button>
            </div>
            <article class="explorer-panel" id="explorer-panel-calibration" role="tabpanel" aria-labelledby="explorer-tab-calibration" data-explorer-panel="calibration">
                <div class="explorer-visual">
                    <div class="explorer-sky" data-explorer-sky="calibration">
                        <canvas aria-hidden="true"></canvas>
                        <span class="sky-side sky-side-before">Reference</span>
                        <span class="sky-side sky-side-after">Observed</span>
                    </div>
                    <div class="explorer-control">
                        <label for="calibration-strength">Illustrative rotation</label>
                        <input id="calibration-strength" type="range" min="0" max="100" value="55" data-explorer-strength="calibration">
                        <output for="calibration-strength" data-explorer-value="calibration">55%</output>
                    </div>
                    <div class="explorer-choice" role="group" aria-label="Possible source of the rotation">
                        <button type="button" data-rotation-source="sky" aria-pressed="true">Cosmic rotation</button>
                        <button type="button" data-rotation-source="detector" aria-pressed="false">Detector offset</button>
                    </div>
                    <p class="explorer-caption" data-source-explanation>Changing the sky's polarization before measurement can rotate the pattern.</p>
                </div>
                <div class="explorer-story">
                    <p class="explorer-kicker">Cosmic birefringence · Calibration</p>
                    <h3>Is the universe rotating light, or is the instrument misaligned?</h3>
                    <p>A real rotation of CMB polarization could point to new physics. A detector angle error can leave a similar signature. The two choices on the left deliberately produce the same picture: one observed map cannot tell them apart.</p>
                    <p>I test relative angles between maps and compare independent calibration routes. The latest ACT–Planck analysis shows why calibration limits the present evidence for cosmic birefringence.</p>
                    <p class="explorer-paper-links">${storyLink("2612.13768", "The ACT–Planck result")} ${storyLink("2609.09149", "The differential calibration test")}</p>
                </div>
            </article>
            <article class="explorer-panel" id="explorer-panel-delensing" role="tabpanel" aria-labelledby="explorer-tab-delensing" data-explorer-panel="delensing" hidden>
                <div class="explorer-visual">
                    <div class="explorer-sky" data-explorer-sky="delensing">
                        <canvas aria-hidden="true"></canvas>
                        <span class="sky-side sky-side-before">Unbent</span>
                        <span class="sky-side sky-side-after">Lensed</span>
                    </div>
                    <div class="explorer-control">
                        <label for="lensing-strength">Illustrative lensing</label>
                        <input id="lensing-strength" type="range" min="0" max="100" value="60" data-explorer-strength="delensing">
                        <output for="lensing-strength" data-explorer-value="delensing">60%</output>
                    </div>
                    <p class="explorer-caption">Drag across the sky to move the exaggerated lens. Delensing estimates a distortion and removes it; this comparison shows the distortion being added.</p>
                </div>
                <div class="explorer-story">
                    <p class="explorer-kicker">Delensing · Faint signals</p>
                    <h3>Remove a cosmic blur to reveal weaker signals.</h3>
                    <p>Gravity bends CMB light on its way to us, complicating the search for subtle polarization patterns. Delensing estimates that distortion so the remaining signal can be measured more precisely.</p>
                    <p>In full-sky simulations, my solo-authored study found roughly 30% tighter constraints on an anisotropic birefringence amplitude after delensing. The study isolates this effect by leaving out foregrounds and instrument systematics.</p>
                    <p class="explorer-paper-links">${storyLink("2503.04708", "Read the delensing study")}</p>
                </div>
            </article>
            <article class="explorer-panel" id="explorer-panel-maps" role="tabpanel" aria-labelledby="explorer-tab-maps" data-explorer-panel="maps" hidden>
                <div class="explorer-visual">
                    <div class="r-slices" data-r-slices role="group" aria-label="Four illustrative polarization maps with different input r values">
                        ${["0", "0.003", "0.01", "0.03"].map((r, index) => `<button type="button" class="r-slice" data-r="${r}" data-r-label="r = ${r}" aria-label="Scenario ${index + 1}: simulated input r equals ${r}"><canvas aria-hidden="true"></canvas><span>0${index + 1}</span></button>`).join("")}
                    </div>
                    <p class="r-readout" role="status" aria-live="polite" data-r-readout>Hover, focus, or tap a slice to reveal its input <i>r</i>. Swipe to see all four.</p>
                    <p class="explorer-caption">The four synthetic maps share one sky pattern. A B-mode pattern is added at increasing illustrative strength. These are input scenarios, not measurements or outputs of the neural network.</p>
                </div>
                <div class="explorer-story">
                    <p class="explorer-kicker">Map-level inference · Machine learning</p>
                    <h3>Can a neural network read the whole sky map?</h3>
                    <p>Instead of first compressing maps into power spectra, we test a spherical neural network that infers the primordial gravitational-wave parameter directly from multifrequency maps.</p>
                    <p>On a matched simulated experiment it reduced error relative to a comparison likelihood. It did not generalize to one more complex dust model: testing where the method fails is essential before applying it to real observations.</p>
                    <p class="explorer-paper-links">${storyLink("2611.24939", "Read the map-level inference paper")}</p>
                </div>
            </article>
        </section>`;

    const home = `
        <section class="hero" aria-labelledby="page-title">
            <div class="sky-view" data-sky>
                <canvas aria-label="Simulated microwave sky. Colour shows temperature and short, slowly turning lines show the direction of polarization." role="img"></canvas>
                <div class="hero-centre">
                    <div class="portrait" data-portrait>
                        ${pictureMarkup({ src: "assets/images/anto.jpg", alt: "Anto Idicherian Lonappan", loading: "", width: "1060", height: "1200", fetchpriority: "high" })}
                    </div>
                    <h1 id="page-title">Anto Idicherian Lonappan</h1>
                    <p class="hero-role">${escapeHtml(person.role)}</p>
                    <p class="typed" data-typed>I study the oldest light in the universe, looking for new physics in the way it is polarized.</p>
                    <p class="hero-actions">
                        <a class="button" href="#research-explorer">Explore my research</a>
                        <a class="button button-night" href="/assets/files/Anto.pdf">Read my CV</a>
                    </p>
                </div>
            </div>
            <div class="sky-foot">
                <p>A simulated sky, with the effects exaggerated. Move across it to bend it, as gravity does.</p>
                <div class="eb" aria-hidden="true"><span>E-mode</span><i><b data-e></b></i><span>B-mode</span></div>
                <button type="button" data-pause>Pause</button>
            </div>
        </section>

        <section class="journey" aria-labelledby="journey-title">
            <h2 id="journey-title">What happens to the oldest light on its way here</h2>
            <p class="section-lead">My research follows that light from its source to the detector, and tries to undo each thing that changed it.</p>
            <canvas class="journey-path" data-journey aria-hidden="true"></canvas>
            <ol class="journey-steps" data-steps>
                ${steps.map((step) => `<li>
                    <h3>${escapeHtml(step.title)}</h3>
                    <p>${escapeHtml(step.text)}</p>
                    ${step.link}
                </li>`).join("")}
            </ol>
        </section>

${researchExplorer}

        <section class="research-news" aria-labelledby="news-title">
            <div class="section-head">
                <h2 id="news-title">Research in the news</h2>
            </div>
            <p class="section-lead">Two reports on the work behind precise CMB polarization measurements.</p>
            <div class="news-grid">
                ${news.map((item) => `<article class="news-card">
                    <p class="news-meta">${escapeHtml(item.source)} <span aria-hidden="true">·</span> <time datetime="${escapeAttribute(item.dateISO)}">${escapeHtml(item.date)}</time></p>
                    <h3>${escapeHtml(item.title)}</h3>
                    <p>${escapeHtml(item.summary)}</p>
                    <div class="news-links">
                        ${link(item.url, "Read the report")}
                        ${storyLink(item.paperId, "Related paper")}
                    </div>
                    ${item.coverage?.length ? `<div class="news-featured">
                        <h4>Featured in</h4>
                        <ul>${item.coverage.map((outlet) => `<li><a${outlet.dark ? ' class="is-dark"' : ""} href="${escapeAttribute(outlet.url)}" aria-label="${escapeAttribute(`${outlet.source}: ${outlet.context}`)}" ${ext}>${outlet.logo ? `<img src="${escapeAttribute(outlet.logo)}" alt="" loading="lazy"><span class="news-brand-name">${escapeHtml(outlet.source)}</span>` : `<span class="news-wordmark">${escapeHtml(outlet.source)}</span>`}</a></li>`).join("")}</ul>
                    </div>` : ""}
                </article>`).join("")}
            </div>
        </section>

        <section class="papers" id="papers" aria-labelledby="papers-title">
            <div class="section-head">
                <h2 id="papers-title">My papers, by topic and year</h2>
                <a href="/publications/">All papers with abstracts</a>
            </div>
            <p class="section-lead">Each spot is a paper. A paper on two topics appears on both lines.</p>
            ${paperMap({ filter: false })}
            <div class="detail" data-details aria-live="polite">${paperDetails}
            </div>
            <div class="detail-nav">
                <button type="button" data-step="1">Older paper</button>
                <button type="button" data-step="-1">Newer paper</button>
            </div>
        </section>

        <section class="about" aria-labelledby="about-title">
            <h2 id="about-title">About me</h2>
            <div>
                <p>${escapeHtml(about.section1)}</p>
                <p>${escapeHtml(about.section2)}</p>
                <p class="links"><a href="/research/">Research and experience</a><a href="/assets/files/Anto.pdf">CV (PDF)</a></p>
            </div>
            <div>${stats}
            </div>
            ${career}
        </section>

        <section class="tutorials" aria-labelledby="tutorials-title">
            <div class="section-head">
                <h2 id="tutorials-title">Learn it yourself</h2>
                <a href="/tutorial/">All tutorials</a>
            </div>
            ${tutorialLines}
        </section>
${contactBand}`;

    const listYears = [...new Set(papers.map(paperYear))].sort((a, b) => b - a);
    const publications = `
        <section class="page-head" aria-labelledby="page-title">
            <div>
                <h1 id="page-title">Publications</h1>
                <p>Pick a spot to jump to that paper, or a topic to see only its papers.</p>
            </div>
            <div>${stats}
            </div>
        </section>
        <section class="map-band" aria-label="Papers by topic and year">${paperMap({ filter: true })}
        </section>
        <section class="list" aria-label="Paper list">
            <div class="list-tools">
                <label for="paper-search">Search papers</label>
                <input id="paper-search" type="search" placeholder="Title, topic, author or arXiv number" autocomplete="off">
                <label class="check"><input type="checkbox" id="first-author"> First author only</label>
                <p data-count aria-live="polite">${papers.length} papers</p>
            </div>
            ${listYears.map((year) => `
            <div class="year" data-year>
                <h2>${year}</h2>
                <div>${papers.filter((paper) => paperYear(paper) === year).map((paper) => {
        const figure = paper.figures && paper.figures[0];
        return `
                    <article class="entry" id="${escapeAttribute(paperId(paper.arxivId))}" data-entry="${escapeAttribute(paper.arxivId)}" data-topics="${paperTopics(paper).join(" ")}"${isFirstAuthor(paper) ? " data-first" : ""} data-search="${escapeAttribute(paperSearchText(paper))}" tabindex="-1">
                        <div>
                            <h3><a href="${escapeAttribute(paper.arxivUrl)}" ${ext}>${renderLatexText(paper.title)}</a></h3>
                            ${paper.authors.length ? `<p class="authors">${authorList(paper.authors)}</p>` : ""}
                            <p class="entry-meta">${escapeHtml([paper.venue, paper.date, `arXiv:${paper.arxivId}`].filter(Boolean).join(", "))}${isFirstAuthor(paper) ? ". <b>First author</b>" : ""}</p>
                            <p class="links">${paperLinks(paper)}</p>
                            ${paper.description ? `<details class="publication-details">
                                <summary>Abstract${figure ? " and figures" : ""}</summary>
                                <p>${renderLatexText(paper.description)}</p>
                                ${codeMarkup(paper)}
                                ${figureMarkup(paper)}
                            </details>` : ""}
                        </div>
                        ${figure ? `<figure>${pictureMarkup({ src: figure.src, alt: figure.alt || paper.title })}</figure>` : ""}
                    </article>`;
    }).join("")}
                </div>
            </div>`).join("")}
            <p class="none" data-none hidden>No papers match. Try a shorter search, or pick another topic.</p>
        </section>
${contactBand}`;

    const tutorialIndex = `
        <section class="page-head" aria-labelledby="page-title">
            <div>
                <h1 id="page-title">Tutorials</h1>
                <p>Follow a line from left to right, or get on at any stop. Each stop is a chapter with code you can copy.</p>
            </div>
        </section>
        <section class="tutorials" aria-label="Tutorial list">${tutorialLines}
        </section>
${contactBand}`;

    // ---- One tutorial: its contents page ----
    const tutorialFiles = (tutorial) => `
                    ${tutorial.notebook ? `<a class="button button-quiet" href="${escapeAttribute(tutorial.notebook)}" download>Notebook</a>` : ""}
                    ${tutorial.pdf ? `<a class="button button-quiet" href="${escapeAttribute(tutorial.pdf)}">PDF</a>` : ""}`;

    const tutorialHome = (tutorial) => `
        <section class="page-head" aria-labelledby="page-title">
            <div>
                <p class="crumb"><a href="/tutorial/">Tutorials</a></p>
                <h1 id="page-title">${escapeHtml(tutorial.title)}</h1>
                <p>${escapeHtml(tutorial.summary)}</p>
                <p class="head-actions">
                    <a class="button" href="${escapeAttribute(tutorial.chapters[0].pathName)}">Start reading</a>${tutorialFiles(tutorial)}
                </p>
            </div>
        </section>
        <section class="stops" aria-labelledby="stops-title">
            <h2 id="stops-title">Chapters</h2>
            <ol>
                ${tutorial.chapters.map((chapter) => `<li><a href="${escapeAttribute(chapter.pathName)}"><strong>${escapeHtml(chapterName(chapter))}</strong>${[chapterName(chapter), "Welcome"].includes(chapter.sectionTitle) ? "" : `<span>${renderLatexText(chapter.sectionTitle || "")}</span>`}</a></li>`).join("")}
            </ol>
        </section>
        ${tutorial.image ? `<figure class="plate">${pictureMarkup({ src: tutorial.image.src, alt: tutorial.image.alt })}<figcaption>${escapeHtml(tutorial.image.caption)} Credit: ${link(tutorial.image.creditUrl, tutorial.image.credit)}</figcaption></figure>` : ""}`;

    // ---- One chapter ----
    const chapterPage = ({ tutorial, index, html }) => {
        const { chapters } = tutorial;
        const previous = chapters[index - 1];
        const next = chapters[index + 1];
        // The chapter's first heading becomes the page title. The rest get ids for the side list.
        const contents = [];
        const body = html.replace(/<h2[^>]*>[\s\S]*?<\/h2>/, "").replace(/<(h2|h3)>([\s\S]*?)<\/\1>/g, (_, tag, text) => {
            const id = `part-${contents.length + 1}`;
            contents.push({ id, text });
            return `<${tag} id="${id}">${text}</${tag}>`;
        });
        return `
        <section class="page-head chapter-head" aria-labelledby="page-title">
            <div>
                <p class="crumb"><a href="/tutorial/">Tutorials</a><a href="${escapeAttribute(tutorial.href)}">${escapeHtml(tutorial.title)}</a></p>
                <h1 id="page-title">${renderLatexText(chapters[index].sectionTitle)}</h1>
                <nav aria-label="Chapters">
                    <ol class="track" style="--stops:${chapters.length}">
                        ${chapters.map((chapter, i) => `<li${i < index ? " class=\"is-past\"" : ""}><a href="${escapeAttribute(chapter.pathName)}"${i === index ? " aria-current=\"page\"" : ""}>${escapeHtml(chapterName(chapter))}</a></li>`).join("")}
                    </ol>
                </nav>
                <p class="stop-now">Stop ${index + 1} of ${chapters.length}: ${escapeHtml(chapterName(chapters[index]))}</p>
            </div>
        </section>
        <section class="reader" aria-label="Chapter text">
            ${contents.length ? `<details class="contents" data-contents open>
                <summary>In this chapter</summary>
                <ol>${contents.map((part) => `<li><a href="#${part.id}">${part.text}</a></li>`).join("")}</ol>
            </details>` : ""}
            <article class="tutorial-chapter" id="${escapeAttribute(chapters[index].slug || "chapter")}">
${body}
            </article>
        </section>
        <nav class="next-stop" aria-label="Previous and next chapter">
            ${previous ? `<a href="${escapeAttribute(previous.pathName)}"><span>Previous stop</span><strong>${escapeHtml(chapterName(previous))}</strong></a>` : `<a href="${escapeAttribute(tutorial.href)}"><span>Back to</span><strong>All chapters</strong></a>`}
            ${next ? `<a href="${escapeAttribute(next.pathName)}"><span>Next stop</span><strong>${escapeHtml(chapterName(next))}</strong></a>` : `<a href="${escapeAttribute(tutorial.notebook || tutorial.href)}"${tutorial.notebook ? " download" : ""}><span>End of the line</span><strong>Download the notebook</strong></a>`}
        </nav>`;
    };

    return { home, publications, research, contact, tutorialIndex, tutorialHome, chapterPage };
};

module.exports = { createSitePages };
