# 3 Visualisation Design

This project is a multi-page data visualisation website about Australian roadside drug and breath testing. The implemented website contains:

- a landing page (`index.html`) that introduces the topic and previews the analytics
- a master dashboard (`dashboard.html`) for broad exploratory analysis
- four audience-specific dashboards for citizens, policymakers, researchers, and media

The overall design goal is to help users move from a high-level overview to more focused questions about trends, geography, demographics, and detection detail.

## 3.1 Website Design

### Website structure

The website follows a hub-and-spoke structure:

1. **Homepage**
   Introduces the topic, explains the dataset scope, previews a combined trend chart, and links users to either the master dashboard or one of the audience-specific views.
2. **Master dashboard**
   Supports deep exploration with global filters for test type, year selection, and jurisdiction selection.
3. **Audience dashboards**
   Repackage the same analytical foundation into simpler role-based stories:
   - Citizens: plain-language public summary
   - Policymakers: intervention and comparison focus
   - Researchers: anomaly and pattern exploration
   - Media: story angles and headline-ready comparisons

### Wireframe of webpage layout

The following low-fidelity wireframe reflects the layout implemented in the code.

#### Homepage wireframe

```text
+----------------------------------------------------------------------------------+
| HERO SECTION                                                                     |
| [Project title] [intro text] [Open Master Dashboard] [Explore Audience Views]   |
|                                                    [Illustration image]         |
+----------------------------------------------------------------------------------+
| ANALYTICS PREVIEW                                                                |
| [National trend preview chart]              [What this dashboard shows]         |
|                                             [Dataset scope and caveats]          |
+----------------------------------------------------------------------------------+
| FAQ / GUIDED ENTRY                                                               |
| [Question cards linking to pre-filtered dashboard states]                        |
+----------------------------------------------------------------------------------+
| AUDIENCE DASHBOARD SUITE                                                         |
| [Citizens] [Policymakers] [Researchers] [Media]                                 |
+----------------------------------------------------------------------------------+
```

#### Master dashboard wireframe

```text
+----------------------------------------------------------------------------------+
| TOP BAR                                                                          |
| [Back to Home] [Title + subtitle]                           [Drug / Breath tabs]|
+----------------------------------------------------------------------------------+
| FILTER BAR                                                                       |
| [Year mode] [Exact/Start/End year] [Jurisdiction dropdown] [Reset]              |
| [Live filter summary]                                                            |
+----------------------------------------------------------------------------------+
| SECTION 01: OVERALL OVERVIEW                                                     |
| [Testing Trend: bar + line chart]        [KPI cards] [Insight summary card]     |
+----------------------------------------------------------------------------------+
| SECTION 02: GEOGRAPHIC PATTERNS                                                  |
| [Jurisdiction choropleth map]            [Positive cases mirrored bar chart]     |
|                                         [Jurisdiction performance line chart]    |
+----------------------------------------------------------------------------------+
| SECTION 03: DEMOGRAPHIC BREAKDOWN                                                |
| [Age x location heatmap]                [Age donut] [Location donut]             |
+----------------------------------------------------------------------------------+
| SECTION 04: DRUG & DETECTION DETAIL                                              |
| [Drug types treemap]                    [Detection method stacked area chart]    |
+----------------------------------------------------------------------------------+
```

#### Audience dashboard wireframe

```text
+----------------------------------------------------------------------------------+
| AUDIENCE HERO                                                                    |
| [Role title] [plain-language description] [link back / link to master dashboard]|
+----------------------------------------------------------------------------------+
| PRIORITY STRIP                                                                   |
| [3 key goals for this audience]                                                  |
+----------------------------------------------------------------------------------+
| TAKEAWAY / STAT CARDS                                                            |
| [headline metrics and short interpretation]                                      |
+----------------------------------------------------------------------------------+
| ROLE-SPECIFIC PANELS                                                             |
| [simple comparison charts / explanatory visuals / focused insights]              |
+----------------------------------------------------------------------------------+
```

### Storyboard of user interaction

The intended user journey is:

1. A user lands on the homepage and quickly understands the topic through the hero text and preview chart.
2. The user chooses an entry path:
   - open the master dashboard for open-ended exploration, or
   - open an audience dashboard for a role-specific summary.
3. In the master dashboard, the user first selects **Drug Test** or **Breath Test**.
4. The user narrows the timeframe using **Exact year** or **Year range**.
5. The user optionally filters or focuses on one or more jurisdictions.
6. The trend chart and KPI cards answer the first question: “Is testing and positivity increasing or decreasing?”
7. The map and jurisdiction comparison charts answer: “Where are outcomes concentrated, and how do states compare?”
8. The heatmap and donut charts answer: “Which age groups and remoteness categories contribute most to positive outcomes?”
9. If the user is exploring drug testing, the treemap and detection-method chart answer: “Which drugs dominate and how are detection methods shifting over time?”
10. If the user wants a simpler interpretation, they can return to one of the audience dashboards, where the same data is reframed into clearer, role-specific narratives.

## 3.2 Visualisation Design

### Chart types chosen and why they are appropriate

The project uses multiple chart types because the dataset includes time series, spatial data, categorical breakdowns, and proportional composition.

- **Combined bar-line chart** for testing trend:
  Bars show testing volume while a line shows positive rate. This is appropriate because it lets users compare absolute activity and relative positivity in the same time-based view.
- **Choropleth map** for jurisdiction map:
  The map supports quick geographic pattern detection and helps users identify where testing volume is concentrated across Australia.
- **Mirrored horizontal bar chart** for positive-case comparison:
  2023 and 2024 are shown on opposite sides of a central axis, making year-to-year comparison by jurisdiction immediate and compact.
- **Multi-line chart** for jurisdiction performance:
  A line per jurisdiction is appropriate for showing trajectories and comparing trends over time.
- **Heatmap** for age group by location:
  The matrix form is suitable because the task is to compare intensity across two categorical dimensions simultaneously.
- **Donut charts** for age mix and location mix:
  These are used for simple part-to-whole summaries after the heatmap reveals where detail is needed.
- **Treemap** for drug types detected:
  Rectangle area represents relative contribution well when the goal is to compare several categories in a compact space.
- **100% stacked area chart** for detection method shift:
  This is appropriate because the question is about proportional change over time rather than raw totals only.

The audience dashboards extend this design system with simpler or more narrative-driven charts such as dumbbell charts, diverging bars, waffle-style summaries, horizontal stacked bars, and compact combo charts. These support the same data story while matching different user needs.

### Adherence to good design principles

#### Graphical integrity

- The master dashboard separates different analytical tasks into different chart types instead of forcing one chart to answer everything.
- The line/bar trend chart uses dual axes, but the encodings are visually separated by colour and mark type to reduce confusion.
- The mirrored comparison chart uses a symmetric axis so 2023 and 2024 can be compared fairly.
- The detection method chart uses a normalized stacked area, which is appropriate because it communicates proportional change clearly.
- Empty states are shown when filters remove all relevant data, preventing users from misreading blank charts as zero values.

#### Accessibility

- The project uses high-contrast text on a dark background to keep labels readable.
- Consistent typography is used through **Rajdhani** for headings and **Space Grotesk** for body text and labels.
- Colours are not the only cue: shape, position, labels, legends, and annotations also carry meaning.
- Tooltips provide exact values so users are not forced to estimate from colour or size alone.
- Buttons and tabs are large enough to work as touch-friendly controls.

#### Scalability and responsiveness

- Layouts are built with CSS grid and flexbox so sections reflow across desktop, tablet, and mobile widths.
- At narrower breakpoints, multi-column chart groups collapse into single-column stacks.
- SVG charts use responsive `viewBox` sizing and are redrawn on window resize.
- Expandable chart cards allow detailed inspection without navigating away from the dashboard.

### Use of graphical elements

- **Colour** distinguishes metrics and categories:
  cyan/blue/violet tones are used for primary series, while category-specific palettes are applied to jurisdictions, donuts, drug types, heatmaps, and method areas.
- **Position** is the primary channel for trend and comparison charts because it is more accurate than angle or area for reading differences.
- **Size/area** is used in the treemap to represent relative importance of drug categories.
- **Intensity** is used in the heatmap and choropleth map to show stronger and weaker concentrations.
- **Annotations and labels** highlight years, jurisdictions, percentages, and totals so users can read both overview and detail.

### Justification of colour, labelling, and layout decisions

- The dark-glass visual style gives the website a consistent identity across the homepage, master dashboard, and audience dashboards.
- Blue and cyan are used heavily for testing activity and quantitative comparison because they are visually calm and distinct on the dark background.
- Violet and magenta are used to separate positive outcomes or alternate categories, helping users distinguish outcome-oriented metrics from raw testing counts.
- Labels are kept close to the chart elements they describe:
  end labels on line charts, inside/outside labels on donut charts, and visible values on heatmap cells and mirrored bars reduce unnecessary eye movement.
- The layout follows an analytical sequence:
  overview first, then geography, then demographic detail, then drug-specific detail. This matches how users commonly move from broad context to focused explanation.

### Use of annotations and tooltips

- Tooltips are used on nearly all chart marks to reveal exact values, percentages, year labels, and jurisdiction names.
- KPI cards and insight cards act as persistent annotations by summarising the current filtered view.
- Legends explain colour encoding where several series appear together.
- Direct labels are used when possible so users do not need to depend on hovering alone.
- Homepage FAQ cards act as navigational annotations because they convert common questions into pre-filtered dashboard views.

## 3.3 Interaction Design

### Interactive features and their role

The interaction design supports guided exploration without overwhelming the user.

- **Tab switching** lets users move between drug and breath datasets.
- **Year mode controls** let users compare a single year or a range of years.
- **Jurisdiction multi-select filtering** narrows the analysis to selected states or territories.
- **Map click focus** highlights a jurisdiction and updates linked charts around that focus.
- **Mini-tabs inside cards** switch chart metrics such as total tests vs positive cases, count vs positive rate, and detail year.
- **Tooltips** reveal exact values and improve precision.
- **Expandable cards** let users enlarge charts for closer inspection.
- **Guided FAQ links** open the master dashboard with pre-filled parameters, reducing the effort needed to answer common questions.
- **Scroll-based reveal motion** helps users read the page in sections and notice hierarchy without excessive animation.

### Interaction table

| Interaction method | Where it appears | Expected user behaviour | System response |
|---|---|---|---|
| Click | Homepage CTA buttons and audience cards | User chooses an entry path | Navigate to the master dashboard or a role-specific dashboard |
| Click | FAQ cards on homepage | User selects a common analytical question | Opens the master dashboard with pre-applied URL parameters and scroll target |
| Click | Drug/Breath tab group | User switches test type | All linked charts, KPIs, and summaries redraw for the selected test type |
| Select dropdown | Year controls | User chooses exact year or year range | Dashboard recalculates trend, geography, and detail charts for that period |
| Click | Jurisdiction multi-select panel | User adds or removes states/territories | Charts and summaries update to reflect the selected jurisdictions |
| Click | Map regions | User focuses on one jurisdiction | Focus state is highlighted and linked charts update to emphasize that jurisdiction |
| Hover / mousemove | Bars, lines, map regions, heatmap cells, treemap tiles, donut slices | User wants precise values | Tooltip appears with exact counts, rates, labels, or proportions |
| Click | Mini-tabs in chart cards | User changes chart metric or detail year | Only the relevant chart section redraws, reducing cognitive load |
| Click | Expand icon on chart card | User wants a closer view of a chart | Chart opens in an enlarged modal-like state with overlay |
| Click | Reset filters / clear focus buttons | User wants to return to the default view | Filters and map focus are cleared and all charts return to their broader context |
| Scroll | Homepage and audience dashboards | User moves down the page | Sections reveal progressively with lightweight motion cues |

### Summary

Overall, the visualisation design combines exploratory analysis and guided storytelling. The master dashboard supports richer comparison and filtering, while the audience dashboards simplify the same data for different levels of expertise. The design choices around chart type, layout, colour, and interaction aim to make the website both analytically useful and easy to navigate.
