import { getThemeById } from "./index.js";

const LOGO =
  "https://files.ecatholic.com/22300/pictures/2023/10/New_Logo-removebg-preview.png?t=1698667444000";
const HERO =
  "https://files.ecatholic.com/22300/pictures/2022/2/IMG_20220128_135216.jpg?t=1644864569000";
const CAMPUS =
  "https://files.ecatholic.com/22300/pictures/2022/4/IMG_20220128_140307.jpg?t=1649711103000";
/**
 * Build a public-site fixture for local theme screenshots.
 * Not used by live parish Firestore data.
 * @param {string} [themeId]
 */
export function buildThemePreviewFixture(themeId = "knights") {
  const theme = getThemeById(themeId);
  const navNodes = [
    { id: "nav_home", type: "page", title: "Home", slug: "", order: 0, pageId: "preview_home" },
    { id: "nav_about", type: "group", title: "About", slug: "about", order: 1, parentId: null },
    { id: "nav_welcome", type: "page", title: "Welcome", slug: "welcome", order: 0, parentId: "nav_about", pageId: "preview_welcome" },
    { id: "nav_staff", type: "page", title: "Faculty & Staff", slug: "faculty-staff", order: 1, parentId: "nav_about", pageId: "preview_staff" },
    { id: "nav_admissions", type: "page", title: "Admissions", slug: "admissions", order: 2, pageId: "preview_admissions" },
    { id: "nav_academics", type: "page", title: "Academics", slug: "academics", order: 3, pageId: "preview_academics" },
    { id: "nav_parents", type: "page", title: "Parents", slug: "parents", order: 4, pageId: "preview_parents" },
    { id: "nav_students", type: "page", title: "Students", slug: "students", order: 5, pageId: "preview_students" },
    { id: "nav_giving", type: "page", title: "Giving", slug: "giving", order: 6, pageId: "preview_giving" },
    { id: "nav_calendar", type: "page", title: "Calendar", slug: "calendar", order: 7, pageId: "preview_calendar" },
    { id: "nav_visit", type: "page", title: "Visiting VCS", slug: "visiting-vcs", order: 0, pageId: "preview_visit" },
    { id: "nav_contact", type: "page", title: "Contact Us", slug: "contact-us", order: 1, pageId: "preview_contact" },
  ];

  const navTree = [
    { id: "nav_home", type: "page", title: "Home", href: "/" },
    {
      id: "nav_about",
      type: "group",
      title: "About",
      href: "/welcome",
      children: [
        { id: "nav_welcome", type: "page", title: "Welcome", href: "/welcome" },
        { id: "nav_staff", type: "page", title: "Faculty & Staff", href: "/faculty-staff" },
      ],
    },
    { id: "nav_admissions", type: "page", title: "Admissions", href: "/admissions" },
    { id: "nav_academics", type: "page", title: "Academics", href: "/academics" },
    { id: "nav_parents", type: "page", title: "Parents", href: "/parents" },
    { id: "nav_students", type: "page", title: "Students", href: "/students" },
    { id: "nav_giving", type: "page", title: "Giving", href: "/giving" },
    { id: "nav_calendar", type: "page", title: "Calendar", href: "/calendar" },
  ];

  const siteConfig = {
    name: "Visitation Catholic School",
    tagline: "Our Faith · Our Families · Our Future",
    design: {
      themeId: theme.id,
      colors: {
        primary: theme.colors.primary,
        secondary: theme.colors.secondary,
        accent: theme.colors.accent,
      },
      fonts: theme.fonts,
      layout: theme.layout,
      structure: theme.structure,
      tokens: theme.tokens,
    },
    headerConfig: {
      showTagline: true,
      showLogo: true,
      logoUrl: LOGO,
      layout: theme.layout.header,
      styles: {
        headerBackground: theme.tokens.colors.background,
        navBackground: "transparent",
        titleColor: theme.tokens.colors.text,
        taglineColor: theme.tokens.colors.text,
        navTextColor: theme.tokens.colors.text,
        titleFont: theme.fonts.heading,
        taglineFont: theme.fonts.body,
        navFont: theme.tokens.fonts.nav || theme.fonts.body,
        titleFontWeight: theme.tokens.typography.headingWeight || "400",
        titleFontSize: theme.tokens.typography.titleSize || "",
        navFontSize: theme.tokens.typography.navSize || "",
      },
    },
    socialMedia: {
      showInHeader: false,
      showInFooter: true,
      items: [{ platform: "facebook", url: "https://www.facebook.com/VCSKnights" }],
    },
    footerConfig: {
      text: "Visitation Catholic School\n4189 NW Visitation Rd. | Forest Grove, OR, 97116\nPhone: 503 357 6990 | Fax: 503 359 0819",
      columns: [
        {
          title: "FIND US HERE.....",
          links: [
            { label: "4189 NW Visitation Rd.", href: "/contact-us" },
            { label: "Forest Grove, OR 97116", href: "/contact-us" },
          ],
        },
        {
          title: "DOCUMENTS & FORMS",
          links: [
            { label: "Washington County Immunization Rates", href: "/admissions" },
            { label: "New Student Application", href: "/admissions" },
            { label: "Preschool Student Contract 2026-27", href: "/preschool" },
            { label: "K-8 Student Contract 2026-2027", href: "/admissions" },
            { label: "Tuition Schedule", href: "/tuition" },
            { label: "Academic Calendar 2026-27", href: "/calendar" },
          ],
        },
      ],
    },
  };

  const page = {
    id: "preview_home",
    slug: "",
    title: "Home",
    layout: "default",
    contentColumns: 2,
    heroSlideshowEnabled: true,
    regions: [
      {
        id: "features",
        modules: [
          {
            id: "mod_tiles",
            type: "feature_tiles",
            region: "features",
            order: 0,
            config: {
              items: [
                { label: "Little Knights Preschool", href: "/preschool", imageSrc: HERO },
                { label: "Our Parish", href: "https://www.visitationfg.org", imageSrc: CAMPUS },
                { label: "Lower the Ceiling", href: "/capital-campaign", imageSrc: CAMPUS },
                { label: "Admissions & Forms", href: "/admissions", imageSrc: HERO },
              ],
            },
          },
          {
            id: "mod_hero",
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
                },
              ],
            },
          },
        ],
      },
      {
        id: "content-1",
        modules: [
          {
            id: "mod_mission",
            type: "text",
            region: "content-1",
            order: 0,
            config: {
              title: "Mission Statement",
              html: `<p>Established in 1883, Visitation of the Blessed Virgin Mary is a Catholic Parish School serving preschool through eighth grade in the Verboort community. Visitation nurtures Christ centered individuals, responsible citizens, and life-long learners who joyfully share the Good News and love of Jesus Christ in accordance with the truths of the Catholic faith.</p>
<p>Visitation Catholic School is located north of Forest Grove in Verboort. Educating students in western Washington County, including Forest Grove, Banks, Hillsboro, Cornelius, North Plains &amp; more! We offer part time PreK 3's, part time &amp; full day PreK 4's, and Kinder-8th grade, under one roof. Come see our beautiful rural campus!</p>`,
            },
          },
        ],
      },
      {
        id: "content-2",
        modules: [
          {
            id: "mod_calendar",
            type: "text",
            region: "content-2",
            order: 0,
            config: {
              title: "Calendar",
              html: `<p><strong>DEC 15</strong><br/>Visitation Catholic School Christmas Program<br/>6:30 pm</p><p>MORE EVENTS</p>`,
            },
          },
        ],
      },
    ],
  };

  const quickLinks = [
    { id: "nav_visit", type: "page", title: "Visiting VCS", href: "/visiting-vcs" },
    { id: "nav_contact", type: "page", title: "Contact Us", href: "/contact-us" },
  ];

  return { theme, siteConfig, page, navTree, navNodes, quickLinks };
}
