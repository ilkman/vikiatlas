# VikiAtlas content and licenses

## Turkish Wikipedia

[İstanbul, revision 38850802](https://tr.wikipedia.org/w/index.php?oldid=38850802) by [Turkish Wikipedia contributors](https://tr.wikipedia.org/w/index.php?title=İstanbul&action=history). The dated example in data/istanbul.json includes a shortened plain-text excerpt without markup, distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Its revision and UTC retrieval time are recorded in the JSON. When refreshing the example, update this notice. For each requested page, the application links its article and source revision and indicates shortening. Verify any extra attribution requirements at the source before redistributing content.

## Photograph

[Wv Istanbul banner.jpg](https://commons.wikimedia.org/wiki/File:Wv_Istanbul_banner.jpg) by [Juraj Patekar](https://www.flickr.com/people/80193169@N08), [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). istanbul.jpg is the Wikimedia Commons 960 px thumbnail, cropped to fit by the interface. No endorsement implied.

## VikiRadar

Recent activity and public log metadata come from [Turkish Wikipedia](https://tr.wikipedia.org/wiki/Special:RecentChanges). Revision excerpts and edit summaries are by Wikipedia contributors. Follow the linked versions, comparison and page history for attribution. Text may be shortened, matching ends removed and wiki markup shown literally. See [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) and check the individual source for additional terms before reuse. No activity capture is bundled.

## Software

### Optional snapshot data

The [Turkish Wikipedia dumps](https://dumps.wikimedia.org/trwiki/) are separate downloads. The network derives link groups, counts and paths from Wikipedia contributors’ public records. Follow each linked article and its history for attribution. Check [Wikimedia dump reuse guidance](https://dumps.wikimedia.org/legal.html) and the applicable [CC BY-SA terms](https://creativecommons.org/licenses/by-sa/4.0/) before sharing content. Linked [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) structured data is available under CC0. No snapshot database or event feed is distributed with this code.

### Application

VikiAtlas code and the project’s own V mark are distributed under [GNU AGPL version 3](https://github.com/ilkman/vikiatlas/blob/main/LICENSE). For the matching source of a hosted build follow **Kaynak kodu / Source code** in the application. This independent project is unaffiliated with the Wikimedia Foundation. Wikipedia and Wikimedia names identify the data source and remain trademarks of their respective owner.

Vite generates `licenses.md` at the site root for bundled JavaScript, including React, Graphology, Radix UI components and [Lucide](https://lucide.dev/license) icons (ISC and the included Feather MIT notice). Keep it with the build. Inter variable webfonts (Latin and Latin Extended) are served locally under the [SIL Open Font License 1.1](./INTER-LICENSE.txt). Installed server and development packages retain their upstream license and notice files.

The local button adapts the [shadcn/ui](https://github.com/shadcn-ui/ui) component. [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) provides styling utilities. Both are distributed under the MIT license.

Copyright (c) 2023 shadcn

Copyright (c) Tailwind Labs, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Contributor discovery and documentation

Article health displays selected headings, template names and citation fields from Turkish, English and German Wikipedia contributors. See the linked revision, history and [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) for each page. VikiAtlas selects and shortens fields, normalizes identifiers and computes counts. The cited works and files have their own rights. No article media or external source copies are bundled for inspection. Sitelinks and P18 statements use [Wikidata structured data](https://www.wikidata.org/wiki/Wikidata:Licensing) under CC0.

The server uses [mwparserfromhell](https://github.com/earwig/mwparserfromhell) 0.7.3 under the MIT license. Preserve its license and copyright notice when redistributing the installed package.

Discovery displays Turkish Wikipedia page titles and evidence from public MediaWiki indexes. Each result links to the article revision and a current verification query. The revision links reach article history and contributors. Index membership can change. No article history or author list is stored by discovery.

The documentation screenshots under docs/screenshots show real data acquired on 24 December 2026. The network map shows selected titles and derived link counts from the 1 December 2026 Turkish Wikipedia dumps credited above. Grouping, example selection, category summaries and coordinates are computed by VikiAtlas. Category titles and memberships come from the same Turkish Wikipedia export. Linked category items use the Wikidata terms above. The atlas excerpt uses the İstanbul revision credited above. The home panorama uses the same credited photograph, cropped with a shaded overlay. The README previews reuse these files. Preserve the excerpt, image and software credits when sharing them. Screenshots are documentation only and are excluded from the web bundle.
