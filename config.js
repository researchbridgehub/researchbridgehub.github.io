/*
 * ResearchBridge site settings
 * ----------------------------
 * This is the only file you need to edit for your own details.
 * Anything in [square brackets] is a placeholder. Replace it, or delete the entry.
 * Set `placeholder: false` on a team member or publication once it holds real details,
 * and the "Placeholder" label disappears.
 */
window.SITE_CONFIG = {
  // Website name. Shown in the header, footer and browser tab.
  siteName: "ResearchBridge",

  // One sentence shown on the About page and in the footer.
  tagline: "A place to find published research, write your own article, and work with researchers who can help.",

  // Address used for the email fallback when no form service is set up.
  // Replace with your real address. Anything ending in @example.com is shown as a placeholder.
  // Public address of the live site (used for canonical links and the sitemap). Change it if you add your own domain.
  siteUrl: "https://researchbridgehub.github.io",

  contactEmail: "rsearchbridge@gmail.com",

  // Form delivery. Leave empty to use the email fallback.
  // To send inquiries straight to your inbox, create a free form on https://formspree.io
  // and paste its endpoint here, for example "https://formspree.io/f/abcdwxyz".
  formEndpoint: "https://formspree.io/f/xkjradgk",

  // Paper search settings.
  openAlex: {
    // Leave empty to call OpenAlex directly from the visitor's browser (no key needed).
    // If you deploy on Netlify and add an OPENALEX_API_KEY, set this to "/api/openalex"
    // so the key stays on the server. See README.md.
    proxyUrl: "",
    // Free key from https://openalex.org/settings/api. Used ONLY when the visitor's own network
    // has run out of free searches (error 429), so normal searches never touch the key's budget.
    apiKey: "",
    // Better: a Cloudflare Worker that keeps the key hidden (tools/openalex-worker.js). Used only on 429.
    fallbackUrl: "https://rb-openalex.rsearchbridge.workers.dev",
    // Offer a saved example result list when OpenAlex can't be reached (useful in previews).
    showSampleOnError: true
  },

  // DOI checks. Crossref needs no key. Leave empty to call Crossref from the browser.
  // On Netlify you can set this to "/api/crossref" so requests go through the server, where
  // CROSSREF_MAILTO (your contact email for Crossref's faster "polite" pool) and
  // CROSSREF_PLUS_TOKEN (only if you pay for Crossref Metadata Plus) stay private. See README.md.
  crossref: {
    proxyUrl: ""
  },

  // Example areas of expertise shown on the Research Support page.
  expertise: [
    "Physics",
    "Materials science",
    "Photocatalysis",
    "Computational materials research"
  ],

  // About page text.
  about: "ResearchBridge was created by Shoaib Siddique under the guidance of Professor Dr. Bo-Tau Liu (劉博滔) to help students and researchers discover scholarly literature across disciplines and find open-access copies where available. We welcome inquiries about research collaboration, literature searches, and scientific manuscript editing.",

  // People shown on the About page, in this order. Add `hidden: true` to keep an entry but not show it.
  // photo: path to an approved portrait (optional); otherwise the initials are shown.
  team: [
    {
      leader: true,                       // shows the "Research Group Leader" label and a larger card
      label: "Research Group Leader",
      name: "Professor Dr. Bo-Tau Liu (劉博滔)",
      initials: "BL",
      photo: "",                          // e.g. "images/bo-tau-liu.jpg" once an approved portrait is added
      role: "Distinguished Professor",
      affiliation: "Department of Chemical and Materials Engineering, National Yunlin University of Science and Technology (YunTech), Taiwan",
      lab: "Optical Films and Interface Materials Laboratory (EC416)",
      bio: "Professor Bo-Tau Liu leads the Optical Films and Interface Materials Laboratory at YunTech. His research focuses on optical films, near-infrared–absorbing materials, solar cells, nanomaterials, and colloid and interface science.",
      email: "",
      links: [
        { label: "Google Scholar", url: "https://scholar.google.com/citations?user=1k-85j8AAAAJ&hl=en" },
        { label: "Laboratory", url: "https://interface.yuntech.edu.tw/Chinese/teacher-/t01.html" },
        { label: "YunTech Faculty Profile", url: "https://che.yuntech.edu.tw/en/facultyview_2.html" }
      ]
    },
    {
      name: "Professor Dr. Muhammad Arshad Kamran",
      initials: "MK",
      photo: "",
      role: "Professor and Head of the Department of Physics",
      extraRole: "Director, Quality Enhancement Cell (QEC)",
      tagline: "Empowering Education and Innovation",
      affiliation: "University of Okara, Okara, Punjab, Pakistan",
      bio: "Prof. Dr. Muhammad Arshad Kamran is Professor and Head of the Department of Physics at the University of Okara. His research includes functional nanomaterials for energy storage and photocatalysis, as well as the electronic and optical properties of materials for visible-light applications.",
      email: "",
      links: []
    },
    {
      name: "Shoaib Siddique",
      initials: "SS",
      photo: "",
      role: "Researcher",
      affiliation: "Department of Chemical and Materials Engineering, National Yunlin University of Science and Technology (YunTech), Taiwan",
      bio: "Shoaib's research interests include near-infrared-absorbing materials, perovskite solar cells, and CO₂ conversion. He uses computational tools such as CASTEP, SCAPS-1D, and MATLAB to study how material properties influence device performance. He welcomes inquiries about research collaboration, literature searches, and scientific manuscript editing.",
      email: "",
      links: []
    },
    {
      name: "Tehreem Tariq",
      hidden: true,   // removed from the About page at the person's request (2026-11-30)
      initials: "TT",
      photo: "",
      role: "Research Scientist",
      affiliation: "Department of Physics and Astronomy “Galileo Galilei,” University of Padova, Padova, Italy; INFN, Laboratori Nazionali di Legnaro, Legnaro, Italy",
      bio: "Tehreem works with INFN’s Legnaro National Laboratories on the DOCET project. Her research focuses on producing, mass-selecting, and decelerating BaF⁺ molecular ion beams for experiments that aim to measure the electron electric dipole moment. She combines experimental beam diagnostics with SIMION modeling to study how low-energy molecular ions can be delivered to a solid parahydrogen target.",
      email: "",
      links: []
    }
  ],

  // Research Community (Supabase). The publishable key is meant to be public; security comes from the
  // database rules in supabase/schema.sql. Never put the service_role / secret key here.
  community: {
    enabled: true,
    supabaseUrl: "https://qonqfugnfmjwjroqkbwc.supabase.co",
    supabaseKey: "sb_publishable_2Y1ksP-JQS_9ZJEqYwbNDg_OEJrbzUV"
  },

  // Your published papers. The section only appears when showPublications is true.
  // Research Support page (services, inquiry form, Propose a Collaboration). false hides it everywhere;
  // "Contact Us" then opens an email to contactEmail instead.
  showSupport: false,

  // Write page: writers may tick a box to send a copy of their draft to you (Netlify Forms, form name "draft-copy").
  // Copies appear in Netlify under Forms. Set enabled: false to remove the option.
  draftCopy: { enabled: true },

  // Find Papers: "Request help accessing this paper" button on every result (Netlify Forms, form name "paper-request").
  paperRequest: { enabled: true },

  showPublications: false,

  // Your published papers. doi: just the DOI (10.xxxx/...). oaUrl: free full-text link if one exists.
  publications: [
    {
      placeholder: true,
      title: "[Title of your published paper]",
      authors: "[Author A, Author B, Author C]",
      journal: "[Journal name]",
      year: "[Year]",
      doi: "",
      oaUrl: ""
    },
    {
      placeholder: true,
      title: "[Title of a second paper]",
      authors: "[Authors]",
      journal: "[Journal name]",
      year: "[Year]",
      doi: "",
      oaUrl: ""
    }
  ]
};
