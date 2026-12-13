#!/usr/bin/env node
/**
 * Seed Visitation Catholic School (vcsknights.org) into Firestore.
 *
 *   node scripts/seed-vcsknights.mjs --dump
 *   node scripts/seed-vcsknights.mjs --apply
 *
 * --apply reads Firebase Admin credentials from .env.local.vcsknights or .env.local.
 * Never pass --project visitation-fg-site / st-edward-np-site / sfa-roy-parish-site / st-mary-vernonia-site.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createFirestoreRest } from "./lib/firestore-rest.mjs";
import { GRADE_COPY, SPECIALIST_COPY } from "./lib/vcsknights-grade-copy.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const PROJECT_ID = "vcs-knights-site";
const DUMP_PATH = join(ROOT, "data", "vcsknights-seed.json");
const LOGO =
  "https://files.ecatholic.com/22300/pictures/2023/10/New_Logo-removebg-preview.png?t=1698667444000";
const HERO =
  "https://files.ecatholic.com/22300/pictures/2022/2/IMG_20220128_135216.jpg?t=1644864569000";
const CAMPUS_IMG =
  "https://files.ecatholic.com/22300/pictures/2022/4/IMG_20220128_140307.jpg?t=1649711103000";
const CAL_ID = "churchsecretary@vcsknights.org";
const SCHOOLSPEAK =
  "https://as4.schoolspeak.com/Secure/Login.aspx?Community=97116001";
const PARISH_URL = "https://www.visitationfg.org";
const PHONE = "503-357-6990";
const ADDRESS_HTML =
  "<p>4189 NW Visitation Rd.<br/>Forest Grove, OR 97116<br/>Phone: 503-357-6990<br/>Fax: 503-359-0819<br/><a href=\"mailto:secretary@vcsknights.org\">secretary@vcsknights.org</a></p>";

let moduleSeq = 0;
function mid(prefix = "mod") {
  moduleSeq += 1;
  return `${prefix}_vcs_${String(moduleSeq).padStart(3, "0")}`;
}

function nowIso() {
  return new Date().toISOString();
}

function textMod(html, title = "", region = "content-1") {
  return {
    id: mid(),
    type: "text",
    region,
    order: 0,
    config: { title, html },
  };
}

function linksMod(title, items, region = "content-1") {
  return {
    id: mid(),
    type: "links",
    region,
    order: 0,
    config: { title, items },
  };
}

function buttonsMod(items, region = "content-1") {
  return {
    id: mid(),
    type: "buttons",
    region,
    order: 0,
    config: { items },
  };
}

function peopleMod(title, people, region = "content-1") {
  return {
    id: mid(),
    type: "people",
    region,
    order: 0,
    config: {
      title,
      people: people.map((person, index) => ({
        id: person.id || `person_${index}_${mid("p")}`,
        name: person.name,
        ...(person.role ? { role: person.role } : {}),
        ...(person.email ? { email: person.email } : {}),
        ...(person.phone ? { phone: person.phone } : {}),
        ...(person.photoUrl ? { photoUrl: person.photoUrl } : {}),
      })),
    },
  };
}

function formMod({ title, description, fields, region = "content-1" }) {
  return {
    id: mid(),
    type: "form",
    region,
    order: 0,
    config: {
      formId: mid("form"),
      title,
      description,
      submitLabel: "Submit",
      successMessage: "Thank you! Your submission has been received.",
      notificationEmails: ["secretary@vcsknights.org"],
      fields,
    },
  };
}

function contactFields() {
  return [
    { id: mid("fld"), type: "text", label: "First Name", required: true },
    { id: mid("fld"), type: "text", label: "Last Name", required: true },
    { id: mid("fld"), type: "email", label: "Email", required: true },
    { id: mid("fld"), type: "phone", label: "Phone Number", required: true },
    { id: mid("fld"), type: "textarea", label: "Message", required: false },
  ];
}

function orderModules(modules) {
  const counts = {};
  return modules.map((mod) => {
    const region = mod.region || "content-1";
    counts[region] = counts[region] || 0;
    const ordered = { ...mod, region, order: counts[region] };
    counts[region] += 1;
    return ordered;
  });
}

function regionsFrom(modules) {
  const ordered = orderModules(modules);
  const ids = ["features", "content-1", "content-2", "sidebar"];
  const extra = [...new Set(ordered.map((m) => m.region))].filter((id) => !ids.includes(id));
  return [...ids, ...extra].map((id) => ({
    id,
    modules: ordered.filter((m) => m.region === id),
  }));
}

function snapshotOf(page) {
  return {
    regions: page.regions,
    layout: page.layout,
    title: page.title,
    seo: page.seo,
    contentMarginX: page.contentMarginX,
  };
}

function makePage({
  id,
  slug,
  title,
  modules,
  layout = "default",
  contentColumns = 1,
  pageType,
  donationConfig,
  heroSlideshowEnabled = false,
  seo,
}) {
  const now = nowIso();
  const page = {
    slug,
    title,
    status: "published",
    layout,
    contentColumns,
    maxModulesPerRegion: 15,
    contentMarginX: "md",
    heroSlideshowEnabled,
    regions: regionsFrom(modules),
    seo: seo || { title, description: "" },
    createdAt: now,
    updatedAt: now,
    publishedAt: now,
    scheduledPublishAt: null,
  };
  if (pageType) page.pageType = pageType;
  if (donationConfig) page.donationConfig = donationConfig;
  page.publishedSnapshot = snapshotOf(page);
  return { id, page };
}

function nav({
  id,
  type,
  title,
  slug,
  parentId,
  order,
  pageId,
  externalUrl,
  isQuickLink = false,
  quickLinkOrder,
  hideInNav,
}) {
  const node = { id, type, title, parentId: parentId ?? null, order, isQuickLink };
  if (slug !== undefined) node.slug = slug;
  if (pageId) node.pageId = pageId;
  if (externalUrl) node.externalUrl = externalUrl;
  if (quickLinkOrder !== undefined) node.quickLinkOrder = quickLinkOrder;
  if (hideInNav) node.hideInNav = true;
  return node;
}

const STAFF = {
  vuky: {
    id: "person_vuky",
    name: "Rev. Michael Vuky",
    role: "Pastor",
    phone: "503-357-3860",
    email: "mvuky@yahoo.com",
    photoUrl:
      "https://files.ecatholic.com/22300/pictures-people-thumb/2024/10/0035_Vuky_Father_Michael_01.jpg?t=1728406807000",
  },
  funk: {
    id: "person_funk",
    name: "Mrs. Carol Funk",
    role: "Principal and 8th grade Math Teacher",
    phone: "503-357-6990 x222",
    email: "cfunk@vcsknights.org",
  },
  kemper: {
    id: "person_kemper",
    name: "Mr. Karl Kemper",
    role: "Vice-Principal",
    phone: PHONE,
    email: "kkemper@vcsknights.org",
  },
  cadiz: {
    id: "person_cadiz_bookkeeper",
    name: "Mr. Michael Cadiz",
    role: "Bookkeeper",
    phone: "503-357-6990 x223",
    email: "bookkeeper@vcsknights.org",
  },
  lucas: {
    id: "person_lucas",
    name: "Mrs. Kay Lucas",
    role: "Secretary",
    phone: PHONE,
    email: "secretary@vcsknights.org",
  },
  arvin: {
    id: "person_arvin",
    name: "Mrs. Amy Arvin",
    role: "Mon/Wed/Fri Preschool Teacher",
    phone: PHONE,
    email: "aarvin@vcsknights.org",
  },
  reding: {
    id: "person_reding",
    name: "Ms. Megan Reding",
    role: "Tues/Thurs Preschool Teacher",
    phone: PHONE,
    email: "mreding@vcsknights.org",
  },
  bottema: {
    id: "person_bottema",
    name: "Miss Rochelle Bottema",
    role: "Kindergarten Teacher",
    phone: PHONE,
    email: "rbottema@vcsknights.org",
    photoUrl:
      "https://files.ecatholic.com/22300/pictures-people-thumb/2025/11/0004_Bottema_Ms._Rochelle_01.jpg?t=1763164466000",
  },
  solheim: {
    id: "person_solheim",
    name: "Mrs. Marcie Solheim",
    role: "1st Grade Teacher",
    phone: PHONE,
    email: "msolheim@vcsknights.org",
    photoUrl: "https://files.ecatholic.com/22300/pictures-people-thumb/2025/11/1st%20grade%20Mrs.%20Marcie%20Solheim.jpg?t=1763165422000",
  },
  kcadiz: {
    id: "person_kcadiz",
    name: "Miss Kaci Cadiz",
    role: "2nd Grade Teacher",
    phone: PHONE,
    email: "kcadiz@vcsknights.org",
    photoUrl: "https://files.ecatholic.com/22300/pictures-people-thumb/2025/11/2nd%20grade%20Miss%20Kaci%20Cadiz.jpg?t=1763165438000",
  },
  foster: {
    id: "person_foster",
    name: "Mrs. Tressa Foster",
    role: "3rd Grade Teacher",
    phone: PHONE,
    email: "tfoster@vcsknights.org",
    photoUrl: "https://files.ecatholic.com/22300/pictures-people-thumb/2025/11/3rd%20grade%20Mrs.%20Tressa%20Foster.jpg?t=1763165452000",
  },
  stone: {
    id: "person_stone",
    name: "Mrs. Michelle Stone",
    role: "4th Grade Teacher",
    phone: PHONE,
    email: "mstone@vcsknights.org",
    photoUrl: "https://files.ecatholic.com/22300/pictures-people-thumb/2025/11/4th%20grade%20Ms.%20Michelle%20Stone.jpg?t=1763165466000",
  },
  stonier: {
    id: "person_stonier",
    name: "Mrs. Amanda Stonier",
    role: "5th Grade Homeroom Teacher",
    phone: PHONE,
    email: "astonier@vcsknights.org",
    photoUrl: "https://files.ecatholic.com/22300/pictures-people-thumb/2025/12/005_Stonier_Mrs._Amanda_01.jpg?t=1764891423000",
  },
  hatton: {
    id: "person_hatton",
    name: "Mrs. Annie Hatton",
    role: "6th Grade Homeroom Teacher and Middle School Math Teacher",
    phone: PHONE,
    email: "ahatton@vcsknights.org",
    photoUrl: "https://files.ecatholic.com/22300/pictures-people-thumb/2025/11/6th%20grade%20Mrs.%20Annie%20Hatton.jpg?t=1763165490000",
  },
  stapp: {
    id: "person_stapp",
    name: "Mr. Daniel Stapp",
    role: "7th Grade Teacher and ELA Teacher",
    phone: PHONE,
    email: "dstapp@vcsknights.org",
    photoUrl: "https://files.ecatholic.com/22300/pictures-people-thumb/2025/12/7th%20grade%20Mr.%20Daniel%20Stapp.jpg?t=1764953371000",
  },
  boldt: {
    id: "person_boldt",
    name: "Mr. Patrick Boldt",
    role: "8th Grade Homeroom Teacher and Middle School Social Studies/Science Teacher",
    phone: PHONE,
    email: "pboldt@vcsknights.org",
    photoUrl: "https://files.ecatholic.com/22300/pictures-people-thumb/2025/11/8th%20grade%20Mr.%20Patrick%20Boldt.jpg?t=1763165505000",
  },
  ruiz: {
    id: "person_ruiz",
    name: "Mrs. Cerma Ruiz",
    role: "Spanish Teacher",
    phone: PHONE,
    email: "cruiz@vcsknights.org",
    photoUrl: "https://files.ecatholic.com/22300/pictures-people-thumb/2025/11/Spanish%20Mrs.%20Cerma%20Ruiz.jpg?t=1763165522000",
  },
  vanderzanden: {
    id: "person_kv",
    name: "Mrs. Kristie Vanderzanden",
    role: "Librarian / Technology",
    phone: PHONE,
    email: "kvanderzanden@vcsknights.org",
    photoUrl: "https://files.ecatholic.com/22300/pictures-people-thumb/2025/11/Librarian%20Mrs.%20Kristie%20Vanderzanden.jpg?t=1763165537000",
  },
  sumera: {
    id: "person_sumera",
    name: "Mr. Isaac Sumera",
    role: "P.E. Teacher",
    phone: PHONE,
    email: "isumera@vcsknights.org",
  },
  duyck: { id: "person_duyck", name: "Mrs. Karen Duyck", role: "Reading Intervention Specialist", phone: PHONE },
  hermance: { id: "person_hermance", name: "Mrs. Amy Hermance", role: "Knights Club Director" },
  baggenstos: {
    id: "person_baggenstos",
    name: "Mrs. Robin Baggenstos",
    role: "Hot Lunch Director",
    photoUrl:
      "https://files.ecatholic.com/22300/pictures-people-thumb/2025/12/0002_Baggenstos_Mrs._Robin_01-1.jpg?t=1764953189000",
  },
  elison: { id: "person_elison", name: "Mr. Paul Elison", role: "Music Teacher", phone: PHONE, email: "pelison@vcsknights.org" },
  scrip: { id: "person_scrip", name: "Scrip Coordinator", role: "Parents' Club SCRIP", phone: PHONE, email: "scrip@vcsknights.org" },
};

function gradePage(id, slug, title, teacher, intro) {
  return makePage({
    id,
    slug,
    title,
    layout: "sidebar-left",
    modules: [
      textMod(intro, title),
      peopleMod("Teacher", [teacher], "sidebar"),
      linksMod("Academics", [
        { label: "Curriculum overview", href: "/academics" },
        { label: "Admissions", href: "/admissions" },
      ], "sidebar"),
    ],
  });
}

export function buildVcsKnightsSeed() {
  moduleSeq = 0;
  const now = nowIso();

  const siteConfig = {
    name: "Visitation Catholic School",
    tagline: "Our Faith · Our Families · Our Future",
    timezone: "America/Los_Angeles",
    canonicalDomain: "https://vcsknights.org",
    seo: {
      title: "Visitation Catholic School | Forest Grove, OR",
      description:
        "Catholic parish school in Verboort serving preschool through 8th grade. Established 1883.",
      faviconUrl: "",
    },
    design: {
      themeId: "knights",
      colors: { primary: "#611921", secondary: "#ffffff", accent: "#611921" },
      fonts: {
        heading: "var(--font-theme-tenor)",
        body: "var(--font-theme-work)",
      },
      layout: { header: "logoLeft", nav: "transparent" },
      structure: {
        headerVariant: "logoInlineNav",
        navVariant: "headerFill",
        footerVariant: "lightSplit",
        moduleVariant: "accentPanel",
        quickLinksVariant: "boxedCta",
        featuresVariant: "tileGrid",
        heroCaptionVariant: "centered",
        headerTone: "light",
        contentBandVariant: "primaryFill",
      },
    },
    headerConfig: {
      showTagline: true,
      showLogo: true,
      logoUrl: LOGO,
      layout: "logoLeft",
      styles: {
        headerBackground: "#ffffff",
        navBackground: "transparent",
        titleColor: "#393c3e",
        taglineColor: "#393c3e",
        navTextColor: "#393c3e",
        titleFont: "var(--font-theme-tenor)",
        taglineFont: "var(--font-theme-work)",
        navFont: "var(--font-theme-work)",
        titleFontWeight: "400",
        titleFontSize: "20px",
        navFontSize: "16px",
      },
    },
    socialMedia: {
      showInHeader: true,
      showInFooter: true,
      items: [{ platform: "facebook", url: "https://www.facebook.com/164019416948906" }],
    },
    footerConfig: {
      text: "Visitation Catholic School · Forest Grove, Oregon",
      styles: {},
      columns: [
        { title: "FIND US HERE.....", html: ADDRESS_HTML },
        {
          title: "DOCUMENTS & FORMS",
          links: [
            { label: "Washington County Immunization Rates", href: "/admissions" },
            { label: "New Student Application", href: "/admissions" },
            { label: "Preschool Student Contract 2026-27", href: "/preschool" },
            { label: "K-8 Student Contract 2026-2027", href: "/admissions" },
            { label: "Tuition Schedule", href: "/tuition" },
            { label: "Academic Calendar 2026-27", href: "/calendar" },
            { label: "Immunization Rates Preschool", href: "/preschool" },
            { label: "Immunization Rates K-8", href: "/admissions" },
          ],
        },
      ],
    },
    massTimes: {
      weekly: { saturday: [], sunday: [], weekday: [] },
      holidays: [],
      special: [],
      holyDays: [],
      adoration: [],
      confession: [],
    },
    createdAt: now,
    updatedAt: now,
  };

  const pages = [
    makePage({
      id: "page_mig_home",
      slug: "",
      title: "Home",
      layout: "default",
      contentColumns: 2,
      heroSlideshowEnabled: true,
      seo: {
        title: "Visitation Catholic School",
        description:
          "Educating students Pre-K through 8th grade in Verboort, north of Forest Grove, Oregon.",
      },
      modules: [
        {
          id: mid(),
          type: "feature_tiles",
          region: "features",
          order: 0,
          config: {
            items: [
              { label: "Little Knights Preschool", href: "/preschool", imageSrc: HERO },
              { label: "Our Parish", href: PARISH_URL, imageSrc: CAMPUS_IMG },
              { label: "Lower the Ceiling", href: "/capital-campaign", imageSrc: CAMPUS_IMG },
              { label: "Admissions & Forms", href: "/admissions", imageSrc: HERO },
            ],
          },
        },
        {
          id: mid(),
          type: "slideshow",
          region: "features",
          order: 1,
          config: {
            slides: [
              {
                src: HERO,
                alt: "Visitation Catholic School campus",
                title: "Visitation Catholic School",
                subtitle: "Educating students Pre-K through 8th grade",
                ctaLabel: "PRE-K–8th GRADE",
                ctaHref: "/admissions",
                objectPositionByViewport: { mobile: "center", tablet: "center", desktop: "center" },
              },
            ],
          },
        },
        textMod(
          `<p>Established in 1883, Visitation of the Blessed Virgin Mary is a Catholic Parish School serving preschool through eighth grade in the Verboort community. Visitation nurtures Christ centered individuals, responsible citizens, and life-long learners who joyfully share the Good News and love of Jesus Christ in accordance with the truths of the Catholic faith.</p>
<p>Visitation Catholic School is located north of Forest Grove in Verboort. Educating students in western Washington County, including Forest Grove, Banks, Hillsboro, Cornelius, North Plains &amp; more! We offer part time PreK 3's, part time &amp; full day PreK 4's, and Kinder-8th grade, under one roof. Come see our beautiful rural campus!</p>
<p><strong>Visitation Catholic School Christmas Program</strong> — Tuesday, December 15, 6:30 PM</p>`,
          "Welcome",
        ),
        buttonsMod([
          { label: "Visiting VCS", href: "/visiting-vcs" },
          { label: "School Spirit Store", href: "/school-spirit-store" },
          { label: "Apply", href: "/admissions" },
        ]),
        {
          id: mid(),
          type: "calendar",
          region: "content-2",
          order: 0,
          config: {
            title: "School Calendar",
            source: "google",
            googleCalendarId: CAL_ID,
            maxEvents: 30,
            previewCount: 5,
          },
        },
        linksMod(
          "Admissions & Forms",
          [
            { label: "New Student Application", href: "/admissions" },
            { label: "Preschool Student Contract", href: "/preschool" },
            { label: "2026-27 K-8 Student Contract", href: "/admissions" },
            { label: "2026-2027 Tuition Schedule", href: "/tuition" },
            { label: "Academic Calendar 2026-27", href: "/calendar" },
            { label: "Immunization Rates", href: "/admissions" },
          ],
          "content-2",
        ),
        {
          id: mid(),
          type: "facebook",
          region: "content-2",
          order: 0,
          config: {
            title: "Facebook",
            pageUrl: "https://www.facebook.com/164019416948906",
            embedUrl: "",
            width: 340,
            height: 500,
          },
        },
      ],
    }),
    makePage({
      id: "page_mig_about_us",
      slug: "about-us",
      title: "About",
      modules: [
        textMod(
          "<p>Visitation Catholic School is a co-educational Catholic parish school in Verboort, serving preschool through eighth grade since 1883.</p>",
          "About",
        ),
        linksMod("Explore", [
          { label: "Welcome", href: "/welcome" },
          { label: "Mission", href: "/mission" },
          { label: "Philosophy", href: "/philosophy" },
          { label: "VCS at a Glance", href: "/vcs-at-a-glance" },
          { label: "Campus", href: "/campus" },
          { label: "History", href: "/history" },
          { label: "Staff", href: "/staff" },
        ]),
      ],
    }),
    makePage({
      id: "page_mig_welcome",
      slug: "welcome",
      title: "Welcome",
      layout: "sidebar-left",
      modules: [
        textMod(
          `<p>Welcome! Visitation Catholic School, established by the Dominican Sisters of San Jose in 1883, has for generations understood the importance of preparing its students for the challenges of the times. Visitation Catholic School, with its religious and spiritual foundation, challenges students to develop their full potential as individuals and contributes to the building of leaders, demanding that each student make a difference in our world. In addition, by requiring a solid foundation in religious and moral education, we give students an opportunity to develop a creative vision and a sense of responsibility for others.</p>
<p>The faculty members at Visitation Catholic School are unsurpassed. They form a community of learning and they see what they do more as a way of life than a job. Daily, they help and encourage their students to learn, to challenge themselves, and to become better people. This is evident as VCS students have developed a strong sense of values, understanding what it means to be human, being unselfish young men and women who want to make a difference in a world that expects a great deal of them.</p>
<p>We encourage you to take some time to search our website to gain a true sense of Visitation Catholic School. It truly is an extraordinary community of faculty, students and parents.</p>`,
          "Welcome",
        ),
        linksMod("About", [
          { label: "Mission", href: "/mission" },
          { label: "Campus", href: "/campus" },
          { label: "Staff", href: "/staff" },
        ], "sidebar"),
      ],
    }),
    makePage({
      id: "page_mig_mission",
      slug: "mission",
      title: "Mission Statement",
      modules: [
        textMod(
          "<p>Established in 1883, Visitation of the Blessed Virgin Mary is a Catholic Parish School serving preschool through eighth grade in the Verboort community. Visitation nurtures Christ centered individuals, responsible citizens, and life-long learners who joyfully share the Good News and love of Jesus Christ in accordance with the truths of the Catholic faith.</p>",
          "Mission Statement",
        ),
      ],
    }),
    makePage({
      id: "page_mig_philosophy",
      slug: "philosophy",
      title: "Our Philosophy",
      modules: [
        textMod(
          `<p>Visitation of the Blessed Virgin Mary Catholic School is devoted to the core principles of Catholic education: inspired by a Supernatural Vision, founded on Christian anthropology, animated by communion and community, imbued with a Catholic worldview, and sustained by Gospel witness. Guided by these values, we strive to build a Christ-centered, welcoming community where every member plays an important and unique role. Rooted in our motto, “Our Faith, Our Family, Our Future,” we are committed to nurturing both the spiritual and academic growth of our students.</p>
<ul>
<li>We recognize parents as the primary educators of their children and work in partnership with them to strengthen the foundation of faith, moral teachings, and virtues.</li>
<li>We complement the work of the parish by offering meaningful opportunities for worship, prayer, reflection, and service.</li>
<li>We cultivate a welcoming environment where every child is respected, valued, and supported.</li>
<li>We provide a rigorous academic program that equips and challenges students to reach their full potential.</li>
<li>We support the continuous professional and spiritual growth of our staff.</li>
</ul>`,
          "Our Philosophy",
        ),
      ],
    }),
    makePage({
      id: "page_mig_vcs_at_a_glance",
      slug: "vcs-at-a-glance",
      title: "VCS at a Glance",
      modules: [
        textMod(
          `<table><tbody>
<tr><th>Description</th><td>Co-educational Catholic school</td></tr>
<tr><th>Campus</th><td>9+ acres</td></tr>
<tr><th>Demographics</th><td>Most students come from Forest Grove, with families also from North Plains, Banks, Cornelius, Hillsboro, Beaverton, and Portland.</td></tr>
<tr><th>Year of founding</th><td>1883</td></tr>
<tr><th>Grades</th><td>Preschool through 8th Grade</td></tr>
<tr><th>Number of students</th><td>202 (K-8)</td></tr>
<tr><th>Hot lunch</th><td>Yes, daily (cooked on-site)</td></tr>
<tr><th>Preschool</th><td>Yes</td></tr>
<tr><th>Average class size</th><td>22</td></tr>
<tr><th>Maximum class size</th><td>25</td></tr>
<tr><th>Number of teachers</th><td>13</td></tr>
<tr><th>Graduate degrees</th><td>60% have advanced degrees</td></tr>
<tr><th>Preschool</th><td>41 (half &amp; full day)</td></tr>
<tr><th>Primary</th><td>65 (Kindergarten–2nd)</td></tr>
<tr><th>Elementary</th><td>69 (Grades 3–5)</td></tr>
<tr><th>Junior High</th><td>68 (Grades 6–8)</td></tr>
<tr><th>Accreditation</th><td>Western Catholic Educational Association</td></tr>
</tbody></table>`,
          "VCS at a Glance",
        ),
      ],
    }),
    makePage({
      id: "page_mig_vcs_traditions",
      slug: "vcs-traditions",
      title: "VCS Traditions",
      modules: [
        textMod(
          `<blockquote><p>“Consistent traditions keep children connected and secure. They give the students milestones and memories. Visitation has many traditions based on Our Faith, Our Families and Our Future.” — Karen Duyck</p></blockquote>
<p>Faith-centered traditions include First Reconciliation, First Communion, the Blessing of the Animals on the Feast of St. Francis, May crowning of Mary, and weekly Mass with each class taking a turn.</p>
<p>Family traditions include the annual Verboort sausage dinner. Catholic Schools Week, the Christmas program, the Spring Musical, Outdoor School, the eighth-grade graduation retreat, and the buddy program are cherished parts of school life.</p>`,
          "VCS Traditions",
        ),
      ],
    }),
    makePage({
      id: "page_mig_sle",
      slug: "schoolwide-learning-expectations",
      title: "Schoolwide Learning Expectations",
      modules: [
        textMod(
          `<p>As a future graduate of Visitation of the Blessed Virgin Mary Catholic School, I will be a…</p>
<h3>Christ Centered Individual</h3>
<ul><li>I love, pray, and talk to God reverently each day.</li><li>I actively participate in the sacraments, Mass, and prayer.</li><li>I know my Catholic faith.</li><li>I make good choices by living the virtues.</li><li>I treat everyone as if they were Christ with kindness and respect.</li><li>I include and welcome all, recognizing everyone as made in God’s image.</li></ul>
<h3>Life Long Learner</h3>
<ul><li>I respect the learning of others and work well in groups.</li><li>I persevere to solve problems.</li><li>I value, respect, and learn about the arts and other cultures.</li><li>I actively listen and communicate clearly.</li><li>I do my best work, and turn in assignments on time.</li><li>I understand and responsibly use the tools of technology.</li></ul>
<h3>Responsible Citizen</h3>
<ul><li>I respect God’s creation, myself, and others.</li><li>I follow school rules and model them for others.</li><li>I humbly serve my community and others.</li><li>I exercise self-control in my words and actions.</li><li>I peacefully resolve conflicts and am considerate of others.</li><li>I treat school, community, and personal property with respect.</li></ul>`,
          "Schoolwide Learning Expectations",
        ),
      ],
    }),
    makePage({
      id: "page_mig_history",
      slug: "history",
      title: "VCS History",
      modules: [
        textMod(
          `<p>Visitation of the Blessed Virgin Mary Catholic School traces its roots back to six Catholic families who traveled from Holland to Wisconsin and then finally settling in Oregon in 1875. In the same year, Father William Verboort transferred from the diocese of Milwaukee to the Archdiocese of Oregon City. After arriving, Father Verboort and the community built an informal school and a church, which was consecrated as St. Francis Xavier Chapel. In 1876, Father Verboort and his parents died of fever. The community was named Verboort that same year. In 1883, a new church was built and named Our Lady of the Visitation. The old church was converted into a two-room schoolhouse. The first lay teacher was Mary DeWire.</p>
<p>Archbishop Blanchet founded the community of The Sisters of Saint Mary of Oregon primarily for the education of the youth in parochial schools. In January 1891, Sister Mary Anthony, Sister Mary Margarite, and a postulant Anna Rotzinger, who became Sister Mary Vincent, became the first Sisters of Saint Mary of Verboort. There has been a sister from the Sisters of Saint Mary of Oregon teaching and assisting at VCS for over a century.</p>
<p>Today, the school continues to provide a tradition of academic excellence, serving culturally diverse students from Visitation and other parishes in the Tualatin Valley.</p>`,
          "VCS History",
        ),
      ],
    }),
    makePage({
      id: "page_mig_campus",
      slug: "campus",
      title: "Campus",
      modules: [
        {
          id: mid(),
          type: "image",
          region: "content-1",
          order: 0,
          config: { title: "Campus", src: CAMPUS_IMG, alt: "Visitation Catholic School campus", caption: "", size: "large" },
        },
        textMod(
          `<p>Visitation Catholic School is located in the small community of Verboort, a few miles off of Hwy 47. Visitation Catholic School is easy to access from Forest Grove, Banks, Hillsboro, North Plains and Gaston. The school and parish are nestled amongst beautiful redwood trees which add to the sense of community.</p>
<p>The main school building is the middle school consisting of 5-8 grade classrooms, computer lab, library, music room, art room and after school care facilities. The elementary grades use the five modular classrooms. The school has a gym and baseball field used for PE, recess and after school sports. There is a play structure and swing sets also used for recess and before and after-school care. The school administration is located in the convent. The Visitation Community sits on 9 acres and consists of the school, parish, convent, rectory, parish center, playground and storage buildings.</p>`,
          "Campus",
        ),
      ],
    }),
    makePage({
      id: "page_mig_policies",
      slug: "policies",
      title: "Policies",
      modules: [
        textMod("<p>School policies for uniforms, wellness, and related family handbooks.</p>", "Policies"),
        linksMod("Policy pages", [
          { label: "Uniform Policy", href: "/uniform-policy" },
          { label: "Wellness Policy", href: "/wellness-policy" },
          { label: "Parent-Student Handbook", href: "/parents" },
        ]),
      ],
    }),
    makePage({
      id: "page_mig_uniform_policy",
      slug: "uniform-policy",
      title: "Uniform Policy",
      modules: [
        textMod(
          `<p>Uniforms are required for Pre-K through 8th grade. The Visitation uniform was designed to foster school pride, be workable by parents and be enforceable by the school. Clothing should as closely as possible match the color swatches in the school office. Uniform pants, skirts, and shorts may be purchased from Land's End, Old Navy, GAP, Sears, J.C. Penney, Target, or any store as long as the policy is followed. Free uniform exchange is available to all parents.</p>
<p><strong>Lands' End</strong> Group #900093865 · Logo #0812292K · 9800 SW Washington Square Rd, Portland, OR 97223 · 503-624-3419. Special order scrip is available.</p>
<p>Free Dress is held on the last Thursday of each month. Spirit Day is held on the second Tuesday of each month (unless noted on the school calendar).</p>`,
          "Uniform Policy",
        ),
      ],
    }),
    makePage({
      id: "page_mig_wellness_policy",
      slug: "wellness-policy",
      title: "Wellness Policy",
      modules: [
        textMod(
          "<p>Visitation Catholic School’s wellness policy supports healthy meals, physical activity, and student well-being. Contact the school office for the current handbook copy.</p>",
          "Wellness Policy",
        ),
      ],
    }),
    makePage({
      id: "page_mig_staff",
      slug: "staff",
      title: "Our Faculty & Staff Directory",
      layout: "sidebar-left",
      modules: [
        peopleMod("Administration", [STAFF.vuky, STAFF.funk, STAFF.kemper, STAFF.cadiz, STAFF.lucas]),
        peopleMod("Faculty", [
          STAFF.arvin, STAFF.reding, STAFF.bottema, STAFF.solheim, STAFF.kcadiz, STAFF.foster,
          STAFF.stone, STAFF.stonier, STAFF.hatton, STAFF.stapp, STAFF.boldt, STAFF.ruiz,
          STAFF.vanderzanden, STAFF.sumera, STAFF.duyck, STAFF.elison,
        ]),
        peopleMod("Staff", [STAFF.hermance, STAFF.baggenstos, STAFF.scrip]),
        formMod({
          title: "Send Us a Message",
          description: "The school office will follow up with you.",
          fields: contactFields(),
          region: "sidebar",
        }),
      ],
    }),
    makePage({
      id: "page_mig_contact_us",
      slug: "contact-us",
      title: "Contact Us",
      layout: "sidebar-left",
      modules: [
        textMod(
          `<p>Welcome to Visitation Catholic School! We feel that your experience of contacting members of the VCS Family should be as simple as possible. With that in mind, consider our website the “portal” to the VCS community.</p>
${ADDRESS_HTML}
<h3>Hours</h3>
<p>The school day normally runs from 8:15 a.m. – 3:15 p.m. On Wednesday, dismissal is at 2:30 p.m.</p>
<h3>Directions</h3>
<p><strong>From Forest Grove</strong> (3.29 miles, about 6 minutes): West onto Hwy-8 (Pacific Ave), immediately right onto Main St. Right onto University Ave. Bear left onto NW Sunset Dr (becomes NW McKibbin Rd). Right onto NW Verboort Rd. Left onto NW Visitation Rd.</p>
<p><strong>From Cornelius:</strong> N 11th Ave to N Adair / OR-8 W, then N 10th Ave (becomes NW Cornelius Schefflin Rd). Roundabout second exit onto NW Verboort Rd, right onto NW Visitation Rd.</p>
<p><strong>From Banks:</strong> South on Hwy-47, left onto NW Osterman Rd, right onto NW Visitation Rd.</p>
<p><strong>From Hillsboro:</strong> West on Hwy-8, north on N 10th Ave / NW Cornelius Schefflin Rd, second roundabout exit onto NW Verboort Rd, right onto NW Visitation Rd.</p>
<p><strong>From Gaston:</strong> OR-47 north, right onto NW Martin Rd, roundabout third exit onto NW Verboort Rd, right onto NW Visitation Rd.</p>`,
          "Contact Us",
        ),
        {
          id: mid(),
          type: "google_maps",
          region: "content-1",
          order: 0,
          config: {
            title: "Where to find us",
            embedUrl:
              "https://www.google.com/maps?q=4189+NW+Visitation+Rd,+Forest+Grove,+OR+97116&output=embed",
            height: 360,
          },
        },
        formMod({
          title: "Send Us a Message",
          description: "",
          fields: contactFields(),
          region: "sidebar",
        }),
      ],
    }),
    makePage({
      id: "page_mig_admissions",
      slug: "admissions",
      title: "Admissions",
      layout: "sidebar-left",
      modules: [
        textMod(
          `<h3>Steps to Apply to K-8</h3>
<ol>
<li>Complete the New Student Application form and pay the application fee.</li>
<li>Tour our campus or attend Open House.</li>
<li>Provide report cards and standardized tests for the last 2 years (grades 1–8).</li>
<li>Schedule a required day visit.</li>
<li>Follow-up after the day visit.</li>
<li>Final acceptance letter emailed.</li>
<li>Learn about tuition assistance.</li>
<li>Submit the completed tuition contract and registration fee.</li>
<li>Provide immunization records, birth certificate, and baptismal certificate if Catholic.</li>
</ol>
<h3>Admissions Priority Policy</h3>
<ol>
<li>Catholic families of Visitation Parish with siblings currently enrolled.</li>
<li>Catholic families of Visitation Parish with no siblings enrolled.</li>
<li>Parishioners of other Catholic parishes without a school (or overenrolled) with siblings enrolled.</li>
<li>Non-Catholic families with siblings currently enrolled.</li>
<li>Children of Visitation Catholic School staff who do not qualify above.</li>
<li>Parishioners of other Catholic parishes without a school (or overenrolled) with no siblings enrolled.</li>
<li>Catholic families who are not Visitation parishioners.</li>
<li>Children whose parents support the philosophy of Catholic education.</li>
</ol>`,
          "Admissions",
        ),
        linksMod("Forms", [
          { label: "Visiting VCS", href: "/visiting-vcs" },
          { label: "Application Policy & Forms", href: "/application-policy-forms" },
          { label: "Tuition Assistance / FACTS", href: "/tuition" },
          { label: "Little Knights Preschool", href: "/preschool" },
        ], "sidebar"),
      ],
    }),
    makePage({
      id: "page_mig_visiting_vcs",
      slug: "visiting-vcs",
      title: "Visiting VCS",
      modules: [
        textMod(
          `<p>Exposing young minds to the powerful combination of education and spirituality since 1883, Visitation Catholic School is open for enrollment and invites you to join Sunday (at the end of January or beginning of February) from 11:00 am – 2:00 pm as we begin National Catholic Schools Week with a Winter Carnival and Open House (dates posted in January on our Home Page). Come meet our staff, visit the classrooms and explore our beautiful campus! If you are unable to attend, call 503-357-6990 to schedule a private tour.</p>
<h3>Student Day Visits</h3>
<ul>
<li><strong>Kindergarten:</strong> half-day 8:15 am – 11:30 am</li>
<li><strong>Grades 1–4:</strong> all day 8:15 am – 3:15 pm (Wednesday dismissal 2:30 pm)</li>
<li><strong>Grades 5–8:</strong> all day with the present grade (Wednesday dismissal 2:30 pm)</li>
</ul>
<p>Email <a href="mailto:secretary@vcsknights.org">secretary@vcsknights.org</a> to schedule.</p>`,
          "Visiting VCS",
        ),
      ],
    }),
    makePage({
      id: "page_mig_application_policy_forms",
      slug: "application-policy-forms",
      title: "Admission Policy",
      modules: [
        textMod(
          `<h3>All new applicants need</h3>
<ul><li>Completed New Student Application and application fee</li><li>Birth certificate</li><li>Current immunizations</li><li>Baptismal certificate (Catholics)</li></ul>
<h3>New students applying for Grades 1–8 also need</h3>
<ul><li>Report cards for the last 2 years</li><li>Standardized tests for the last 2 years</li></ul>
<p>A child may be admitted to kindergarten if the fifth birthday occurs on or before September 1, and to first grade if the sixth birthday occurs on or before September 1 (Archdiocese Policy 3060). Transfer students in grades 1–8 conference with the principal and spend at least one day at Visitation for informal assessment. Admission is on a twelve-week probationary period.</p>
<p>Catholic schools of the Archdiocese of Portland do not discriminate on the basis of race, color, national and/or ethnic origin, age, sex or disability in administration of educational policies, scholarship programs, and athletic and other school administered programs.</p>`,
          "Admission Policy",
        ),
      ],
    }),
    makePage({
      id: "page_mig_tuition",
      slug: "tuition",
      title: "Tuition Assistance / FACTS",
      modules: [
        textMod(
          `<p>Payment of tuition is required for all children enrolled at Visitation Catholic School. VCS depends on tuition, funding from the parish, fundraising, and grants. See the current tuition schedule (linked from Admissions) for rates.</p>
<p>Registered parishioners of Visitation Catholic Church must complete parish registration to receive the parishioner/subsidized rate. Registered parishioners of a neighboring Catholic parish without a school must complete the Archdiocese of Portland Out-of-Parish Form.</p>
<p>Tuition may be paid in full by cash, check, Visa or MasterCard (4% processing fee). A 2.5% discount is given for tuition paid in full by July 1; 1.5% by August 1. Monthly payments use FACTS ($45 annual fee).</p>
<p>Limited parish tuition grant money is available. Families must apply through FACTS Grant and Aid. The Archdiocesan FACTS deadline is typically January 31 for the following school year.</p>`,
          "Tuition Assistance / FACTS",
        ),
        linksMod("Related", [
          { label: "Sponsor a Student", href: "/sponsor-a-student" },
          { label: "Admissions", href: "/admissions" },
        ]),
      ],
    }),
    makePage({
      id: "page_mig_general_requirements",
      slug: "general-requirements",
      title: "General Requirements",
      modules: [
        textMod(
          `<p>Tuition agreements are renewable annually, typically sent in March. Homework is assigned daily in grades 1–8 (about 20–35 minutes in grade 1, up to 90–120 minutes in grades 7–8). Progress reports are issued halfway through each trimester. Parent/teacher conferences are scheduled in October.</p>
<p>Students in grades 4–8 whose trimester GPA falls below 1.67 (C-) are placed on academic probation. Year-end failure in any two academic subjects in grades 4–7 can be reason for dismissal. No student may re-enroll or graduate until all financial obligations have been met.</p>`,
          "General Requirements",
        ),
      ],
    }),
    makePage({
      id: "page_mig_testimonials",
      slug: "testimonials",
      title: "Testimonials",
      modules: [
        textMod(
          `<p>Families have chosen a faith-based education at Visitation Catholic School for over 130 years.</p>
<blockquote><p>Visitation Catholic School has been part of our families for three generations. The reasons we have continued to go to Visitation School are: having God as the center of our life, small class size and the loving and caring staff. — Kathy</p></blockquote>
<blockquote><p>I love Visitation. I’ve taught at many schools throughout Oregon in my 55 years of teaching. This is by far the best school I’ve worked in. — Sr. M Clare</p></blockquote>
<blockquote><p>I love how the older children treat the younger children with care and respect. Visitation is like a big family. — Amber</p></blockquote>
<blockquote><p>We like Visitation because of the small classes. The small setting provides opportunities for children to gain leadership skills. — Doris</p></blockquote>
<blockquote><p>Sending our boys to Visitation School was the best decision we made. — Dana</p></blockquote>`,
          "Testimonials",
        ),
      ],
    }),
    makePage({
      id: "page_mig_academics",
      slug: "academics",
      title: "Academics",
      modules: [
        textMod(
          `<p>When it comes to describing the VCS educational mission, perhaps Janet Erskine Stuart, rscj, said it best: “Our educational mission converges to this — to give personal worth to each child, worth of character, strength of principles and anchorage on faith.” Visitation Catholic School educates to the whole person, forming both the heart and mind of its students.</p>`,
          "Academics",
        ),
        linksMod("Curriculum", [
          { label: "Preschool", href: "/preschool" },
          { label: "Kindergarten", href: "/kindergarten" },
          { label: "1st Grade", href: "/1st-grade" },
          { label: "2nd Grade", href: "/2nd-grade" },
          { label: "3rd Grade", href: "/3rd-grade" },
          { label: "4th Grade", href: "/4th-grade" },
          { label: "5th Grade", href: "/5th-grade" },
          { label: "6th Grade", href: "/6th-grade" },
          { label: "7th Grade", href: "/7th-grade" },
          { label: "8th Grade", href: "/8th-grade" },
          { label: "Library", href: "/library" },
          { label: "Spanish", href: "/spanish" },
          { label: "Technology", href: "/technology" },
          { label: "Music", href: "/music" },
          { label: "P.E.", href: "/physical-education" },
        ]),
      ],
    }),
    makePage({
      id: "page_mig_preschool",
      slug: "preschool",
      title: "Visitation Little Knights Preschool",
      layout: "sidebar-left",
      modules: [
        textMod(
          `<p>Our goal is to provide the highest quality preschool experience for your child which will assist him or her to develop socially, intellectually, spiritually, emotionally, and physically. Preschool classes begin the first week of September and end the first week of June. Preschool students wear school uniform.</p>
<p>A $100 non-refundable registration fee per child and non-refundable first month’s tuition are due with the New Student Information Form by June 1st. Tuition may be paid over 9 additional months, August–April. A minimum of 10 volunteer hours is required per family with participation in at least one major fundraiser.</p>
<h3>Programs</h3>
<p><strong>3-year-olds</strong> (Tuesdays and Thursdays): Morning 8:15–11:15 a.m. ($1,800/year); Full-day 8:15 a.m.–3:15 p.m. ($3,600/year).</p>
<p><strong>4-year-olds</strong> three or five days: Morning $2,100/year; 3-day full-day $4,200/year; 5-day full-day $6,600/year. Wednesday full-day dismissal is 2:30 p.m.</p>`,
          "Little Knights Preschool",
        ),
        peopleMod("Preschool Teachers", [STAFF.reding, STAFF.arvin], "sidebar"),
        linksMod("More", [
          { label: "Preschool Academics", href: "/preschool-academics" },
          { label: "Apply", href: "/admissions" },
        ], "sidebar"),
      ],
    }),
    makePage({
      id: "page_mig_preschool_academics",
      slug: "preschool-academics",
      title: "Preschool Academics",
      modules: [
        textMod(
          `<p>Preschool academics include religion, language arts, mathematics, science, social studies, music/art, and P.E. Religion emphasizes awareness of a loving God, prayer, Bible stories, Christian values, and the meaning of Christmas and Easter.</p>
<p>Special events include Teddy Bear Picnic, Pumpkin Patch, Harvest Party, Operation Christmas Child, Christmas Program, Preschool Fitness Olympics, Mother’s Day Tea, Grandparents Day, and an end-of-year zoo trip or bowling party.</p>`,
          "Preschool Academics",
        ),
        peopleMod("Teachers", [STAFF.reding, STAFF.arvin]),
      ],
    }),
    makePage({
      id: "page_mig_kindergarten",
      slug: "kindergarten",
      title: "Kindergarten",
      layout: "sidebar-left",
      modules: [
        textMod(
          `<p>Kindergarten at Visitation includes religion, reading, writing, communication, mathematics, science, social studies, and art, plus specialist classes in P.E., music, Spanish, library, and technology.</p>
<blockquote><p>“My faith is an important part of whom I am and God has given me a special responsibility and privilege to be a light in this dark world. I am truly blessed to work and teach God’s children and see the light of Christ grow in each of them.”</p></blockquote>
<p>Students learn core prayers, weekly Mass, letters and sounds, 20 basic sight words, numerals 0–20, and the needs of community helpers. Field trips, guest speakers, and service projects enrich the year.</p>`,
          "Kindergarten",
        ),
        peopleMod("Teacher", [STAFF.bottema], "sidebar"),
      ],
    }),
    gradePage("page_mig_1st_grade", "1st-grade", "1st Grade", STAFF.solheim, GRADE_COPY.first),
    gradePage("page_mig_2nd_grade", "2nd-grade", "2nd Grade", STAFF.kcadiz, GRADE_COPY.second),
    gradePage("page_mig_3rd_grade", "3rd-grade", "3rd Grade", STAFF.foster, GRADE_COPY.third),
    gradePage("page_mig_4th_grade", "4th-grade", "4th Grade", STAFF.stone, GRADE_COPY.fourth),
    gradePage("page_mig_5th_grade", "5th-grade", "5th Grade", STAFF.stonier, GRADE_COPY.fifth),
    gradePage("page_mig_6th_grade", "6th-grade", "6th Grade", STAFF.hatton, GRADE_COPY.sixth),
    gradePage("page_mig_7th_grade", "7th-grade", "7th Grade", STAFF.stapp, GRADE_COPY.seventh),
    gradePage("page_mig_8th_grade", "8th-grade", "8th Grade", STAFF.boldt, GRADE_COPY.eighth),
    makePage({
      id: "page_mig_music",
      slug: "music",
      title: "Music",
      layout: "sidebar-left",
      modules: [
        textMod(
          `<p>All students perform in a yearly Christmas musical and a Spring program. Students in K–8 participate in music class twice a week — singing, playing instruments, reading notation, and studying music of various cultures. Fourth grade learns recorder in the spring. Middle school prepares a spring musical.</p>
<blockquote><p>“I believe that music is a language of the spirit. It is a unique and profound gift from God.” — Mr. Paul Elison</p></blockquote>`,
          "Music",
        ),
        peopleMod("Music Teacher", [STAFF.elison], "sidebar"),
      ],
    }),
    makePage({
      id: "page_mig_spanish",
      slug: "spanish",
      title: "Spanish",
      layout: "sidebar-left",
      modules: [
        textMod(SPECIALIST_COPY.spanish, "Spanish"),
        peopleMod("Spanish Teacher", [STAFF.ruiz], "sidebar"),
      ],
    }),
    makePage({
      id: "page_mig_technology",
      slug: "technology",
      title: "Technology",
      layout: "sidebar-left",
      modules: [
        textMod(SPECIALIST_COPY.technology, "Technology"),
        peopleMod("Technology / Library", [STAFF.vanderzanden], "sidebar"),
      ],
    }),
    makePage({
      id: "page_mig_library",
      slug: "library",
      title: "Library",
      layout: "sidebar-left",
      modules: [
        textMod(SPECIALIST_COPY.library, "Library"),
        peopleMod("Librarian", [STAFF.vanderzanden], "sidebar"),
      ],
    }),
    makePage({
      id: "page_mig_pe",
      slug: "physical-education",
      title: "Physical Education",
      layout: "sidebar-left",
      modules: [
        textMod(SPECIALIST_COPY.pe, "Physical Education"),
        peopleMod("P.E. Teacher", [STAFF.sumera], "sidebar"),
        linksMod("Related", [{ label: "CYO Sports", href: "/cyo-sports" }], "sidebar"),
      ],
    }),
    makePage({
      id: "page_mig_parents",
      slug: "parents",
      title: "Parents",
      modules: [
        textMod(
          "<p>Part of a commitment to Visitation Catholic School is partnership with parents. Every parent is a member of the Parents' Club. Volunteer as a room parent, lunch room helper, coach, or technology advisor.</p>",
          "Parents",
        ),
        linksMod("Family resources", [
          { label: "Parents Club", href: "/parents-club" },
          { label: "VIP Hours", href: "/vip-hours" },
          { label: "Knights' Club (Before & After Care)", href: "/before-after-school-care" },
          { label: "Hot Lunch", href: "/hot-lunch-program" },
          { label: "Inclement Weather", href: "/cancellation-policy" },
          { label: "School Advisory Council", href: "/sac" },
          { label: "SCRIP", href: "/scrip-program" },
          { label: "SchoolSpeak login", href: SCHOOLSPEAK },
        ]),
      ],
    }),
    makePage({
      id: "page_mig_parents_club",
      slug: "parents-club",
      title: "Parents Club",
      modules: [
        textMod(
          `<p>The Parents Club helps create a sense of community and assists the school financially through fundraising. All parents of students are members and are welcome at meetings. The club meets on the second Tuesday of the month via Zoom and in person in the Knights Club room during the school year.</p>
<p><strong>Executive Board:</strong> Marissa Van Dyke, President; Vice-President vacant; Renee Moyer, Secretary; Marlen Saechao, Treasurer.</p>`,
          "Parents Club",
        ),
      ],
    }),
    makePage({
      id: "page_mig_vip_hours",
      slug: "vip-hours",
      title: "VIP Hours",
      modules: [
        textMod(
          `<p>The Visitation Involvement Program (VIP) involves parents in their children's education. Preschool families contribute 10 volunteer hours including at least one major fundraiser. Kindergarten through eighth grade: 20 hours for single-parent and new families, 40 hours for two-parent families. Unworked hours are billed at $100/required hour and $50/general hour.</p>
<p>Each two-parent family must work ten hours on Verboort Sausage and Kraut Festival day (five hours for single-parent families). All families spend a minimum of four hours on the Visitation Dinner/Auction (three on the auction weekend) and a $100 donation or procured items.</p>`,
          "VIP Hours",
        ),
      ],
    }),
    makePage({
      id: "page_mig_knights_club",
      slug: "before-after-school-care",
      title: "Before & After School Care",
      layout: "sidebar-left",
      modules: [
        textMod(
          `<p>The Knights' Club provides before and after school care for Visitation students only, ages 3 to 12, directed by Mrs. Amy Hermance. Hours typically include 7:00–7:50 a.m. before school and after school until 6:00 p.m., with snack, homework time, and play. Wednesday after-care starts at 2:45 p.m. and includes movie time (G-rated; PG with parent approval).</p>`,
          "Knights' Club",
        ),
        peopleMod("Director", [STAFF.hermance], "sidebar"),
      ],
    }),
    makePage({
      id: "page_mig_hot_lunch",
      slug: "hot-lunch-program",
      title: "Hot Lunch Program",
      layout: "sidebar-left",
      modules: [
        textMod(
          `<p>Students have a choice of three hot lunch options per day. All meals come with fruit, vegetables, and milk. Orders are placed a month in advance on SchoolSpeak.</p>
<table><tbody>
<tr><th>Hot lunch</th><td>$3.00</td></tr>
<tr><th>Extra entree</th><td>$1.35</td></tr>
<tr><th>Water card</th><td>$14.00 (40 punches)</td></tr>
<tr><th>Milk card</th><td>$20.00 (40 punches)</td></tr>
</tbody></table>
<p>Prices subject to change. This institution is an equal opportunity provider.</p>`,
          "Hot Lunch Program",
        ),
        peopleMod("Hot Lunch Director", [STAFF.baggenstos], "sidebar"),
      ],
    }),
    makePage({
      id: "page_mig_cancellation",
      slug: "cancellation-policy",
      title: "Inclement Weather Closing",
      modules: [
        textMod(
          "<p>In the event of an emergency closing, Visitation uses SchoolMessenger (and SchoolReach) automated voice and email to announce closures, delays, or other announcements. A two-hour delayed opening starts school at 10:15 a.m. There is no before school care during a two-hour late start.</p>",
          "Inclement Weather Closing",
        ),
      ],
    }),
    makePage({
      id: "page_mig_sac",
      slug: "sac",
      title: "School Advisory Council (SAC)",
      modules: [
        textMod(
          `<p>The School Advisory Council is a consultative body that advises the principal and pastor on policy and the operational budget. It is not a grievance committee. Meetings are on Thursday of the fourth week of each month at 7:00 p.m. during the school year.</p>
<p><strong>Members:</strong> Pastor Fr. Michael Vuky; Principal Carol Funk; Chair Nick Jones; Vice Chair Andrew Fifield; Secretary Tiffany Evey; Jasmine Broadhead; Christopher Ferranti; Leola Miranda; Parents Club President Marissa Van Dyke; Marketing Advisor Kristie Vanderzanden.</p>`,
          "School Advisory Council",
        ),
      ],
    }),
    makePage({
      id: "page_mig_scrip",
      slug: "scrip-program",
      title: "Scrip Program",
      modules: [
        textMod(
          `<p>SCRIP is managed by the Parents’ Club and required for all VCS families. The school purchases gift cards at a discount and sells them at face value (typically 2%–20%). Each family must purchase scrip providing $100 in profit, or opt out by paying $100. Amounts over $100 earn a 50/50 rebate with the Parents' Club.</p>
<p>Buy in-stock SCRIP 8:15–8:45 a.m. Mondays, Wednesdays, and Fridays in the Convent, after weekend Masses, via the RaiseRight app, or email <a href="mailto:scrip@vcsknights.org">scrip@vcsknights.org</a>. Special orders: Shopwithscrip.com.</p>`,
          "Scrip Program",
        ),
        peopleMod("Coordinator", [STAFF.scrip]),
      ],
    }),
    makePage({
      id: "page_mig_students",
      slug: "students",
      title: "Students",
      modules: [
        textMod("<p>Student life at Visitation includes CYO sports, after-school choir, and Student Council.</p>", "Students"),
        linksMod("Student life", [
          { label: "CYO Sports", href: "/cyo-sports" },
          { label: "After School Choir", href: "/after-school-activities" },
          { label: "Student Council", href: "/student-council" },
        ]),
      ],
    }),
    makePage({
      id: "page_mig_cyo",
      slug: "cyo-sports",
      title: "CYO Sports",
      modules: [
        textMod(
          `<p>Visitation partners with St. Francis in Roy (Banks) for volleyball and basketball teams in grades 3–8. Track and field partners with St. Francis and St. Matthew's in Hillsboro. Students can participate in any CYO club sport; only basketball, volleyball, and track have school teams. Fees are paid directly to CYO.</p>
<p>Updates: Facebook group St. Francis/Visitation—CYO.</p>`,
          "CYO Sports",
        ),
      ],
    }),
    makePage({
      id: "page_mig_after_school",
      slug: "after-school-activities",
      title: "After School Choir",
      modules: [
        textMod(
          "<p>Visitation's after-school choir, the Visitation Choral Union, gives 4th–8th graders intensive training in choral singing and vocal technique. Students perform classical, folk, and popular music.</p>",
          "After School Choir",
        ),
      ],
    }),
    makePage({
      id: "page_mig_student_council",
      slug: "student-council",
      title: "Student Council",
      modules: [
        textMod(
          "<p>Student Council serves the school as a liaison between students and administration and reinforces school spirit. Each September, grades 4–8 vote for leadership. A new student administration rotates each trimester. Offices include President, Vice President, Treasurer, Secretary, Communications Officer, and Fifth and Fourth Grade Representatives.</p>",
          "Student Council",
        ),
      ],
    }),
    makePage({
      id: "page_mig_giving",
      slug: "giving",
      title: "Giving",
      pageType: "donation",
      donationConfig: {
        title: "Give to Visitation Catholic School",
        description:
          "A Visitation Catholic education is treasured for a lifetime. Tuition alone cannot sustain programs, faculty, and campus. Your support of the Annual Fund, tuition assistance, and campus upgrades directly impacts student life.",
        funds: [
          { id: "annual", label: "Annual Fund", description: "Programs, faculty, and campus needs" },
          { id: "tuition-aid", label: "Tuition Assistance", description: "Sponsor-a-Student and grants" },
          { id: "capital", label: "Lower the Ceiling / Capital Campaign", description: "Phase II gym, arts, and kitchen" },
        ],
        presetAmountsCents: [2500, 5000, 10000, 25000, 50000],
        comments: { enabled: true, label: "Comments", placeholder: "Dedication or notes" },
      },
      modules: [
        textMod(
          "<p>Members of our Visitation parish community — parents, alumni, friends, grandparents, faculty, and staff — are asked to lend their financial support. Click below to donate, or explore capital campaign and sponsor-a-student options.</p>",
          "Giving to VCS",
        ),
        buttonsMod([
          { label: "Capital Campaign", href: "/capital-campaign" },
          { label: "Sponsor a Student", href: "/sponsor-a-student" },
          { label: "Corporate Matching", href: "/corporate-matching-funds" },
        ]),
      ],
    }),
    makePage({
      id: "page_mig_capital_campaign",
      slug: "capital-campaign",
      title: "Lower the Ceiling",
      pageType: "donation",
      donationConfig: {
        title: "Donate Now — Lower the Ceiling",
        description:
          "Phase I (20,000 sq ft of classrooms, offices, library, science lab, and multipurpose room) is complete. Phase II is 14,000 sq ft of new gym, performing arts stage, music room, and kitchen. Projected construction cost is $3,200,000 plus $800,000 soft costs.",
        funds: [{ id: "phase-ii", label: "Phase II — Arts & Athletics", description: "Gym, performing arts, music, kitchen" }],
        presetAmountsCents: [5000, 10000, 25000, 50000, 100000],
        comments: { enabled: true, label: "Comments", placeholder: "" },
      },
      modules: [
        textMod(
          `<p>Phase I: 20,000 square feet of new classrooms, administrative offices, library, science lab, and multipurpose room is complete (moved in May 2019). Phase II: 14,000 square feet new gym, performing arts stage, music room, and kitchen — Cultivating Arts &amp; Athletics for Community.</p>
<p>Any amount, large or small, makes a difference in the lives of our kids.</p>`,
          "Lower the Ceiling",
        ),
        {
          id: mid(),
          type: "photo_albums",
          region: "content-1",
          order: 0,
          config: {
            title: "Capital Campaign Images",
            albums: [
              {
                label: "Capital Campaign",
                href: "/photoalbums",
                imageSrc: "https://vcsknights.org/thumb/photoalbums/capital-campaign/Aerial%20High%20-%20Phase%201.jpg",
                photoCount: 7,
              },
            ],
          },
        },
      ],
    }),
    makePage({
      id: "page_mig_matching",
      slug: "corporate-matching-funds",
      title: "Corporate Matching Funds",
      modules: [
        textMod(
          `<p>Many companies match employees' donation of time or skills. Companies that have made matching contributions include State Farm, Wells Fargo, Intel (Benevity), Nike, Boeing, Genentech, and Bi-Mart.</p>`,
          "Corporate Matching Funds",
        ),
      ],
    }),
    makePage({
      id: "page_mig_sponsor",
      slug: "sponsor-a-student",
      title: "Sponsor a Student",
      pageType: "donation",
      donationConfig: {
        title: "Sponsor a Student",
        description:
          "Currently 44% of students receive financial aid. Tax-deductible gifts to the Sponsor-a-Student Program help families facing hardship stay at Visitation.",
        funds: [{ id: "sponsor", label: "Sponsor-a-Student", description: "Tuition assistance" }],
        presetAmountsCents: [5000, 10000, 25000, 50000],
        comments: { enabled: true, label: "Comments", placeholder: "" },
      },
      modules: [
        textMod(
          "<p>Each year, Visitation families, parishioners, alumni and friends help families touched by difficulties. Please consider a tax-deductible donation to Sponsor-a-Student.</p>",
          "Sponsor a Student",
        ),
      ],
    }),
    makePage({
      id: "page_mig_spirit_store",
      slug: "school-spirit-store",
      title: "School Spirit Store",
      modules: [
        textMod(
          "<p>To purchase items contact <a href=\"mailto:secretary@vcsknights.org\">secretary@vcsknights.org</a>.</p>",
          "School Spirit Store",
        ),
        {
          id: mid(),
          type: "feature_tiles",
          region: "content-1",
          order: 0,
          config: {
            items: [
              { label: "Sketchers Backpack", href: "mailto:secretary@vcsknights.org", imageSrc: "https://files.ecatholic.com/22300/pictures-people-thumb/2025/12/16%203-4x12x6%20Sketcher%20backpack1.jpg?t=1764954475000" },
              { label: "Quilted Cinch Bag", href: "mailto:secretary@vcsknights.org", imageSrc: "" },
              { label: "VCS Water Bottle", href: "mailto:secretary@vcsknights.org", imageSrc: "" },
              { label: "Soft Fleece Lap Blanket", href: "mailto:secretary@vcsknights.org", imageSrc: "" },
              { label: "Soft Fleece Roll-up Blanket", href: "mailto:secretary@vcsknights.org", imageSrc: "" },
              { label: "Sticker", href: "mailto:secretary@vcsknights.org", imageSrc: "" },
              { label: "School Logo Hoodie", href: "mailto:secretary@vcsknights.org", imageSrc: "" },
            ],
          },
        },
      ],
    }),
    makePage({
      id: "page_mig_calendar",
      slug: "calendar",
      title: "Calendar",
      modules: [
        {
          id: mid(),
          type: "calendar",
          region: "content-1",
          order: 0,
          config: {
            title: "School Calendar",
            source: "google",
            googleCalendarId: CAL_ID,
            maxEvents: 50,
            previewCount: 10,
          },
        },
      ],
    }),
    makePage({
      id: "page_mig_photo_albums",
      slug: "photoalbums",
      title: "Photo Albums",
      modules: [
        {
          id: mid(),
          type: "photo_albums",
          region: "content-1",
          order: 0,
          config: {
            title: "Photo Albums",
            albums: [
              {
                label: "Capital Campaign",
                href: "/capital-campaign",
                imageSrc: "https://vcsknights.org/thumb/photoalbums/capital-campaign/Aerial%20High%20-%20Phase%201.jpg",
                photoCount: 7,
              },
              {
                label: "Preschool",
                href: "/preschool",
                imageSrc: HERO,
                photoCount: 0,
              },
            ],
          },
        },
      ],
    }),
    makePage({
      id: "page_mig_bulletins",
      slug: "bulletins",
      title: "Bulletins",
      pageType: "bulletins",
      modules: [
        textMod(
          "<p>School and parish bulletins will appear here after PDFs are uploaded in Builder → Admin → Bulletins.</p>",
          "Bulletins",
        ),
      ],
    }),
  ];

  const navNodes = [
    nav({ id: "nav_home", type: "page", title: "Home", slug: "", parentId: null, order: 0, pageId: "page_mig_home" }),
    nav({ id: "nav_about", type: "group", title: "About Us", slug: "about-us", parentId: null, order: 1, pageId: "page_mig_about_us" }),
    nav({ id: "nav_welcome", type: "page", title: "Welcome", slug: "welcome", parentId: "nav_about", order: 0, pageId: "page_mig_welcome" }),
    nav({ id: "nav_mission", type: "page", title: "Mission", slug: "mission", parentId: "nav_about", order: 1, pageId: "page_mig_mission" }),
    nav({ id: "nav_philosophy", type: "page", title: "Philosophy", slug: "philosophy", parentId: "nav_about", order: 2, pageId: "page_mig_philosophy" }),
    nav({ id: "nav_glance", type: "page", title: "VCS at a Glance", slug: "vcs-at-a-glance", parentId: "nav_about", order: 3, pageId: "page_mig_vcs_at_a_glance" }),
    nav({ id: "nav_traditions", type: "page", title: "VCS Traditions", slug: "vcs-traditions", parentId: "nav_about", order: 4, pageId: "page_mig_vcs_traditions" }),
    nav({ id: "nav_sle", type: "page", title: "Learning Expectations", slug: "schoolwide-learning-expectations", parentId: "nav_about", order: 5, pageId: "page_mig_sle" }),
    nav({ id: "nav_history", type: "page", title: "History", slug: "history", parentId: "nav_about", order: 6, pageId: "page_mig_history" }),
    nav({ id: "nav_campus", type: "page", title: "Campus", slug: "campus", parentId: "nav_about", order: 7, pageId: "page_mig_campus" }),
    nav({ id: "nav_policies", type: "group", title: "Policies", slug: "policies", parentId: "nav_about", order: 8, pageId: "page_mig_policies" }),
    nav({ id: "nav_uniform", type: "page", title: "Uniform Policy", slug: "uniform-policy", parentId: "nav_policies", order: 0, pageId: "page_mig_uniform_policy" }),
    nav({ id: "nav_wellness", type: "page", title: "Wellness Policy", slug: "wellness-policy", parentId: "nav_policies", order: 1, pageId: "page_mig_wellness_policy" }),
    nav({ id: "nav_staff", type: "page", title: "Staff", slug: "staff", parentId: "nav_about", order: 9, pageId: "page_mig_staff" }),
    nav({ id: "nav_contact", type: "page", title: "Contact Us", slug: "contact-us", parentId: "nav_about", order: 10, pageId: "page_mig_contact_us" }),
    nav({ id: "nav_admissions", type: "group", title: "Admissions", slug: "admissions", parentId: null, order: 2, pageId: "page_mig_admissions", isQuickLink: true, quickLinkOrder: 3 }),
    nav({ id: "nav_visiting", type: "page", title: "Visiting VCS", slug: "visiting-vcs", parentId: "nav_admissions", order: 0, pageId: "page_mig_visiting_vcs" }),
    nav({ id: "nav_app_policy", type: "page", title: "Application Policy & Forms", slug: "application-policy-forms", parentId: "nav_admissions", order: 1, pageId: "page_mig_application_policy_forms" }),
    nav({ id: "nav_tuition", type: "page", title: "Tuition / FACTS", slug: "tuition", parentId: "nav_admissions", order: 2, pageId: "page_mig_tuition" }),
    nav({ id: "nav_general", type: "page", title: "General Requirements", slug: "general-requirements", parentId: "nav_admissions", order: 3, pageId: "page_mig_general_requirements" }),
    nav({ id: "nav_testimonials", type: "page", title: "Testimonials", slug: "testimonials", parentId: "nav_admissions", order: 4, pageId: "page_mig_testimonials" }),
    nav({ id: "nav_academics", type: "group", title: "Academics", slug: "academics", parentId: null, order: 3, pageId: "page_mig_academics" }),
    nav({ id: "nav_preschool", type: "group", title: "Preschool", slug: "preschool", parentId: "nav_academics", order: 0, pageId: "page_mig_preschool", isQuickLink: true, quickLinkOrder: 0 }),
    nav({ id: "nav_prek_acad", type: "page", title: "Preschool Academics", slug: "preschool-academics", parentId: "nav_preschool", order: 0, pageId: "page_mig_preschool_academics" }),
    nav({ id: "nav_k", type: "page", title: "Kindergarten", slug: "kindergarten", parentId: "nav_academics", order: 1, pageId: "page_mig_kindergarten" }),
    nav({ id: "nav_1", type: "page", title: "1st Grade", slug: "1st-grade", parentId: "nav_academics", order: 2, pageId: "page_mig_1st_grade" }),
    nav({ id: "nav_2", type: "page", title: "2nd Grade", slug: "2nd-grade", parentId: "nav_academics", order: 3, pageId: "page_mig_2nd_grade" }),
    nav({ id: "nav_3", type: "page", title: "3rd Grade", slug: "3rd-grade", parentId: "nav_academics", order: 4, pageId: "page_mig_3rd_grade" }),
    nav({ id: "nav_4", type: "page", title: "4th Grade", slug: "4th-grade", parentId: "nav_academics", order: 5, pageId: "page_mig_4th_grade" }),
    nav({ id: "nav_5", type: "page", title: "5th Grade", slug: "5th-grade", parentId: "nav_academics", order: 6, pageId: "page_mig_5th_grade" }),
    nav({ id: "nav_6", type: "page", title: "6th Grade", slug: "6th-grade", parentId: "nav_academics", order: 7, pageId: "page_mig_6th_grade" }),
    nav({ id: "nav_7", type: "page", title: "7th Grade", slug: "7th-grade", parentId: "nav_academics", order: 8, pageId: "page_mig_7th_grade" }),
    nav({ id: "nav_8", type: "page", title: "8th Grade", slug: "8th-grade", parentId: "nav_academics", order: 9, pageId: "page_mig_8th_grade" }),
    nav({ id: "nav_music", type: "page", title: "Music", slug: "music", parentId: "nav_academics", order: 10, pageId: "page_mig_music" }),
    nav({ id: "nav_spanish", type: "page", title: "Spanish", slug: "spanish", parentId: "nav_academics", order: 11, pageId: "page_mig_spanish" }),
    nav({ id: "nav_tech", type: "page", title: "Technology", slug: "technology", parentId: "nav_academics", order: 12, pageId: "page_mig_technology" }),
    nav({ id: "nav_library", type: "page", title: "Library", slug: "library", parentId: "nav_academics", order: 13, pageId: "page_mig_library" }),
    nav({ id: "nav_pe", type: "page", title: "P.E.", slug: "physical-education", parentId: "nav_academics", order: 14, pageId: "page_mig_pe" }),
    nav({ id: "nav_parents", type: "group", title: "Parents", slug: "parents", parentId: null, order: 4, pageId: "page_mig_parents" }),
    nav({ id: "nav_pclub", type: "page", title: "Parents Club", slug: "parents-club", parentId: "nav_parents", order: 0, pageId: "page_mig_parents_club" }),
    nav({ id: "nav_vip", type: "page", title: "VIP Hours", slug: "vip-hours", parentId: "nav_parents", order: 1, pageId: "page_mig_vip_hours" }),
    nav({ id: "nav_kclub", type: "page", title: "Before & After Care", slug: "before-after-school-care", parentId: "nav_parents", order: 2, pageId: "page_mig_knights_club" }),
    nav({ id: "nav_lunch", type: "page", title: "Hot Lunch", slug: "hot-lunch-program", parentId: "nav_parents", order: 3, pageId: "page_mig_hot_lunch" }),
    nav({ id: "nav_weather", type: "page", title: "Inclement Weather", slug: "cancellation-policy", parentId: "nav_parents", order: 4, pageId: "page_mig_cancellation" }),
    nav({ id: "nav_sac", type: "page", title: "School Advisory Council", slug: "sac", parentId: "nav_parents", order: 5, pageId: "page_mig_sac" }),
    nav({ id: "nav_scrip", type: "page", title: "SCRIP", slug: "scrip-program", parentId: "nav_parents", order: 6, pageId: "page_mig_scrip" }),
    nav({ id: "nav_students", type: "group", title: "Students", slug: "students", parentId: null, order: 5, pageId: "page_mig_students" }),
    nav({ id: "nav_cyo", type: "page", title: "CYO Sports", slug: "cyo-sports", parentId: "nav_students", order: 0, pageId: "page_mig_cyo" }),
    nav({ id: "nav_choir", type: "page", title: "After School Choir", slug: "after-school-activities", parentId: "nav_students", order: 1, pageId: "page_mig_after_school" }),
    nav({ id: "nav_stuco", type: "page", title: "Student Council", slug: "student-council", parentId: "nav_students", order: 2, pageId: "page_mig_student_council" }),
    nav({ id: "nav_giving", type: "group", title: "Giving", slug: "giving", parentId: null, order: 6, pageId: "page_mig_giving" }),
    nav({ id: "nav_capital", type: "page", title: "Lower the Ceiling", slug: "capital-campaign", parentId: "nav_giving", order: 0, pageId: "page_mig_capital_campaign", isQuickLink: true, quickLinkOrder: 2 }),
    nav({ id: "nav_match", type: "page", title: "Corporate Matching", slug: "corporate-matching-funds", parentId: "nav_giving", order: 1, pageId: "page_mig_matching" }),
    nav({ id: "nav_sponsor", type: "page", title: "Sponsor a Student", slug: "sponsor-a-student", parentId: "nav_giving", order: 2, pageId: "page_mig_sponsor" }),
    nav({ id: "nav_store", type: "page", title: "School Spirit Store", slug: "school-spirit-store", parentId: null, order: 7, pageId: "page_mig_spirit_store" }),
    nav({ id: "nav_calendar", type: "page", title: "Calendar", slug: "calendar", parentId: null, order: 8, pageId: "page_mig_calendar" }),
    nav({ id: "nav_photos", type: "page", title: "Photo Albums", slug: "photoalbums", parentId: null, order: 9, pageId: "page_mig_photo_albums" }),
    nav({ id: "nav_bulletins", type: "page", title: "Bulletins", slug: "bulletins", parentId: null, order: 10, pageId: "page_mig_bulletins" }),
    nav({ id: "nav_parish", type: "link", title: "Our Parish", parentId: null, order: 11, externalUrl: PARISH_URL, isQuickLink: true, quickLinkOrder: 1 }),
    nav({ id: "nav_schoolspeak", type: "link", title: "SchoolSpeak", parentId: null, order: 12, externalUrl: SCHOOLSPEAK, hideInNav: true }),
  ];

  const mediaFolders = [
    { id: "pictures-root", data: { name: "Pictures", type: "pictures", parentId: null, order: 0, createdAt: now } },
    { id: "documents-root", data: { name: "Documents", type: "documents", parentId: null, order: 1, createdAt: now } },
    { id: "unused-pictures", data: { name: "Unused Pictures", type: "pictures", parentId: null, order: 2, createdAt: now } },
  ];

  return { projectId: PROJECT_ID, siteConfig, pages, navNodes, mediaFolders };
}

function loadEnvFile(path) {
  try {
    for (const line of readFileSync(path, "utf8").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
  } catch {
    /* optional */
  }
}

async function applySeed(seed) {
  loadEnvFile(join(ROOT, ".env.local.vcsknights"));
  loadEnvFile(join(ROOT, ".env.local"));
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error("Firebase Admin credentials missing from .env.local.vcsknights or .env.local");
  }
  if (projectId !== PROJECT_ID) {
    throw new Error(`Refusing to seed project ${projectId}; expected ${PROJECT_ID}`);
  }

  const db = await createFirestoreRest({ projectId, clientEmail, privateKey });
  await db.collection("site").doc("config").set(seed.siteConfig);
  for (const folder of seed.mediaFolders) {
    await db.collection("mediaFolders").doc(folder.id).set(folder.data);
  }
  for (const { id, page } of seed.pages) {
    await db.collection("pages").doc(id).set(page);
  }
  const existingNav = await db.collection("navNodes").listAll();
  for (const { id } of existingNav) {
    await db.collection("navNodes").doc(id).delete();
  }
  for (const node of seed.navNodes) {
    await db.collection("navNodes").doc(node.id).set(node);
  }
  console.log(
    `Seeded ${PROJECT_ID}: ${seed.pages.length} pages, ${seed.navNodes.length} nav nodes.`,
  );
}

function dumpSeed(seed) {
  mkdirSync(dirname(DUMP_PATH), { recursive: true });
  const json = {
    projectId: seed.projectId,
    generatedAt: nowIso(),
    pageCount: seed.pages.length,
    navCount: seed.navNodes.length,
    siteConfig: seed.siteConfig,
    pages: Object.fromEntries(seed.pages.map(({ id, page }) => [id, page])),
    navNodes: seed.navNodes,
    mediaFolders: seed.mediaFolders,
  };
  writeFileSync(DUMP_PATH, `${JSON.stringify(json, null, 2)}\n`);
  console.log(`Wrote ${DUMP_PATH} (${seed.pages.length} pages, ${seed.navNodes.length} nav nodes)`);
}

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
  console.log(`Usage: node scripts/seed-vcsknights.mjs [--dump] [--apply]
  --dump   Write data/vcsknights-seed.json
  --apply  Write to Firestore project ${PROJECT_ID} only`);
  process.exit(0);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const seed = buildVcsKnightsSeed();
  if (args.includes("--dump") || !args.includes("--apply")) {
    dumpSeed(seed);
  }
  if (args.includes("--apply")) {
    applySeed(seed).catch((err) => {
      console.error(err.message || err);
      process.exit(1);
    });
  }
}
