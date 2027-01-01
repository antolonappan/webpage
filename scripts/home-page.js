// Home page template. Content comes from data/, so a new first paper in
// data/research/config.json shows up here on the next build.

const topics = [
    { key: "birefringence", label: "Cosmic birefringence", test: /birefringence/i },
    { key: "lensing", label: "Lensing and delensing", test: /lens/i },
    { key: "bmodes", label: "Inflation and B-modes", test: /inflation|B\$?-mode/i },
    { key: "calibration", label: "Calibration", test: /calibration|bandpass/i }
];
const otherTopic = { key: "other", label: "Surveys and cosmology" };

const paperTopics = (paper) => {
    const found = topics.filter((topic) => topic.test.test(paper.title)).map((topic) => topic.key);
    return found.length ? found : [otherTopic.key];
};

// Long author lists are already cut short in generated.json and end in "et al."
const shortAuthors = (authors) => (authors.length <= 5
    ? authors.join(", ")
    : `${authors.slice(0, 3).join(", ")} et al.`);

const paperYear = (paper) => (String(paper.date).match(/\d{4}/) || String(paper.published).match(/\d{4}/) || [""])[0];

const renderHomeContent = ({ papers, about, profile, contacts, tutorialChapters, escapeHtml, escapeAttribute, renderLatexText, pictureMarkup, iconSvg }) => {
    const ext = "target=\"_blank\" rel=\"noopener noreferrer\"";
    const latest = papers[0];
    const figure = latest.figures && latest.figures[0];
    const byId = new Map(papers.map((paper) => [paper.arxivId, paper]));
    const cite = (id, text) => {
        const paper = byId.get(id);
        return paper ? `<a href="${escapeAttribute(paper.arxivUrl)}" ${ext}>${escapeHtml(text)}</a>` : "";
    };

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
            link: cite("2609.09149", "A consistency test for it")
        }
    ];

    const counts = papers.reduce((all, paper) => {
        paperTopics(paper).forEach((key) => { all[key] = (all[key] || 0) + 1; });
        return all;
    }, {});
    const filters = [{ key: "all", label: "All papers" }, ...topics, otherTopic]
        .filter((topic) => topic.key === "all" || counts[topic.key]);

    const paperRows = papers.map((paper) => `
                <li data-topics="${paperTopics(paper).join(" ")}">
                    <span class="paper-year">${escapeHtml(paperYear(paper))}</span>
                    <div>
                        <h3><a href="${escapeAttribute(paper.arxivUrl)}" ${ext}>${renderLatexText(paper.title)}</a></h3>
                        ${paper.authors.length ? `<p>${escapeHtml(shortAuthors(paper.authors))}</p>` : ""}
                    </div>
                    <span class="paper-venue">${escapeHtml(paper.venue || "arXiv")}</span>
                    <span class="paper-links">
                        <a href="${escapeAttribute(paper.pdfUrl)}" ${ext}>PDF</a>
                        ${paper.code && paper.code[0] ? `<a href="${escapeAttribute(paper.code[0].url)}" ${ext}>Code</a>` : ""}
                    </span>
                </li>`).join("");

    return `
        <section class="hero" aria-labelledby="page-title">
            <div class="hero-copy">
                <h1 id="page-title">Anto Idicherian Lonappan</h1>
                <p class="hero-role">Postdoctoral fellow in cosmology, University of California, San Diego</p>
                <p class="hero-lead">I work on the faint signals hidden in the polarization of the cosmic microwave background, and build the methods that turn them into tests of fundamental physics.</p>
                <p class="hero-actions">
                    <a class="button" href="#papers">See my papers</a>
                    <a class="button button-quiet" href="/assets/files/Anto.pdf">Read my CV</a>
                </p>
            </div>
            <div class="sky">
                <div class="sky-view" data-sky>
                    <canvas aria-label="Simulated patch of microwave sky. Colour shows temperature and short lines show the direction of polarization." role="img"></canvas>
                    <p class="sky-hint">Move across the sky to bend it, as gravity does</p>
                    <button type="button" class="sky-pause" data-sky-pause>Pause</button>
                </div>
                <div class="sky-controls">
                    <label for="sky-beta">Rotate the polarization <output for="sky-beta" data-beta-out>0°</output></label>
                    <input id="sky-beta" type="range" min="0" max="45" step="0.5" value="0">
                    <div class="eb" aria-hidden="true"><span data-e></span></div>
                    <p class="eb-text" data-eb-text>All of the pattern is E-mode.</p>
                </div>
                <p class="sky-note">A simulated sky with both effects exaggerated. The rotations I look for are well under one degree.</p>
            </div>
        </section>

        <section class="journey" aria-labelledby="journey-title">
            <h2 id="journey-title">What happens to the oldest light on its way here</h2>
            <p class="section-lead">My research follows that light from its source to the detector, and tries to undo each thing that changed it.</p>
            <canvas class="journey-path" data-journey aria-hidden="true"></canvas>
            <ol class="journey-steps">
                ${steps.map((step) => `<li>
                    <h3>${escapeHtml(step.title)}</h3>
                    <p>${escapeHtml(step.text)}</p>
                    ${step.link}
                </li>`).join("")}
            </ol>
        </section>

        <section class="latest" aria-labelledby="latest-title">
            <div>
                <p class="latest-label">Latest paper, ${escapeHtml(latest.date || paperYear(latest))}</p>
                <h2 id="latest-title">${renderLatexText(latest.title)}</h2>
                <p>${renderLatexText(latest.description.split(". ").slice(0, 2).join(". ").replace(/--/g, "–"))}.</p>
                <p class="latest-actions">
                    <a class="button" href="${escapeAttribute(latest.arxivUrl)}" ${ext}>Read on arXiv</a>
                    <a class="button button-quiet" href="${escapeAttribute(latest.pdfUrl)}" ${ext}>PDF</a>
                </p>
            </div>
            ${figure ? `<figure>${pictureMarkup({ src: figure.src, alt: figure.alt || latest.title })}</figure>` : ""}
        </section>

        <section class="papers" id="papers" aria-labelledby="papers-title">
            <div class="papers-head">
                <h2 id="papers-title">Selected papers</h2>
                <a href="/publications/">Abstracts, figures and search</a>
            </div>
            <div class="filters" role="group" aria-label="Filter papers by topic">
                ${filters.map((topic) => `<button type="button" data-filter="${topic.key}" aria-pressed="${topic.key === "all"}">${escapeHtml(topic.label)} <span>${topic.key === "all" ? papers.length : counts[topic.key]}</span></button>`).join("")}
            </div>
            <ol class="paper-list">${paperRows}
            </ol>
        </section>

        <section class="about" aria-labelledby="about-title">
            <div class="about-photo">
                ${pictureMarkup({ src: "assets/images/anto.jpg", alt: "Anto Idicherian Lonappan", width: "1060", height: "1200" })}
            </div>
            <div class="about-copy">
                <h2 id="about-title">About me</h2>
                <p>${escapeHtml(about.section1)}</p>
                <p>${escapeHtml(about.section2)}</p>
                <p><a href="/research/">How I got here</a></p>
                <dl>
                    ${profile.scholarStats.map((stat) => `<div><dt>${escapeHtml(stat.label)}</dt><dd>${escapeHtml(stat.value)}</dd></div>`).join("")}
                </dl>
                <p class="stats-date"><a href="${escapeAttribute(profile.scholarUrl)}" ${ext}>Google Scholar</a>, ${escapeHtml(profile.statsUpdated)}</p>
            </div>
        </section>

        <section class="tutorial-band" aria-labelledby="tutorial-title">
            <div>
                <h2 id="tutorial-title">Learn the CMB from first principles</h2>
                <p>A tutorial that goes from the expanding universe to lensing and gravitational waves, with code you can copy and a companion notebook.</p>
                <a class="button" href="/tutorial/cmb/">Open the tutorial</a>
            </div>
            <ol>
                ${tutorialChapters.filter((chapter) => /^\d/.test(chapter.label)).map((chapter) => `<li><a href="${escapeAttribute(chapter.pathName)}">${escapeHtml(chapter.label.replace(/^\d+\.\s*/, ""))}</a></li>`).join("")}
            </ol>
        </section>

        <section class="contact-band" aria-labelledby="contact-title">
            <h2 id="contact-title">Get in touch</h2>
            <p>Seminar invitations, collaboration ideas and research questions are welcome.</p>
            <ul>
                ${contacts.map((contact) => `<li><a href="${escapeAttribute(contact.href)}"${contact.kind === "email" ? "" : ` ${ext}`}>${iconSvg(contact.kind)}<span>${escapeHtml(contact.label)}<strong>${escapeHtml(contact.value)}</strong></span></a></li>`).join("")}
            </ul>
        </section>`;
};

module.exports = { renderHomeContent };
