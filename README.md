# ExecScout for Jaspers Terminal

Compare support for executive pay with the election of the compensation committee chair at the same S&P 500 company meeting. Open a row to see the vote counts, the SEC filing and the source for the chair role.

## Install

[Download execscout-0.1.0.zip](https://github.com/Bortlesboat/jaspers-execscout/releases/download/v0.1.0/execscout-0.1.0.zip)

In [Jaspers Terminal](https://github.com/JaspersAI/terminal/blob/main/docs/installing-plugins.md), open **Settings → Plugins → Add a plugin → Choose file…** and select `execscout-0.1.0.zip`. Review the plugin before installing. Add **Pay vs. compensation chair** to a workspace, or ask the assistant to open `execscout/votes` for WELL.

The data source needs no API key. It requests three public files from `openbb.execscout.org` and filters them locally. The plugin sends no search terms or portfolio to ExecScout. Jaspers handles workspace state, dataset storage and any data you choose to share with your model. Links open through the host when you choose one.

## Read the results

- **Gap** is director support minus pay support in percentage points. A positive number means the director received more support. The plugin calculates both percentages from the counts and rounds the displayed values separately.
- **Pay** uses votes for divided by votes for and against. **Director** adds votes withheld to that denominator when reported. Abstentions and broker non-votes are excluded.
- **Chair roster** is the date ExecScout checked the role. It may be later than the vote. A match does not establish who chaired the committee on meeting day, why shareholders voted as they did, or whether the two ballots had identical voting rights.
- **Coverage** counts matched issuers once. Co-chairs have distinct rows. An issuer missing from the results may have no matched director election. No vote is inferred.

The source `execscout/oversight` accepts an optional `symbols` array of up to 50 exact uppercase tickers, such as `["WELL", "BF-B"]`. The view accepts `query`, `order` (`largest`, `smallest`, `pay` or `ticker`) and `page`. An exact ticker takes precedence over part of a company or chair name. Check the dates above the results. The SDK can retain a previous result after a refresh fails.

## Data

[ExecScout](https://execscout.org/data) publishes the [chair matches](https://openbb.execscout.org/pay-chairs.json), [say-on-pay votes](https://openbb.execscout.org/sp500/say-on-pay.json) and [director elections](https://openbb.execscout.org/sp500/director-votes.json) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This plugin joins by company, ticker, meeting, filing and director ID, verifies published support, and recalculates and ranks the gaps. Credit ExecScout, link the license and describe changes if you reuse the data. No vote data is bundled.

## Development

Use Node 24. Run `npm ci --ignore-scripts`, `npm test`, `npm run typecheck`, `npm run format:check`, then `npm run package`. The tests use synthetic fixtures. The package contains source and documentation only. Jaspers provides React, Zod and the SDK at runtime. See [the SDK](https://github.com/JaspersAI/terminal/blob/main/docs/sdk-reference.md).

## License

The code is available under the [MIT License](LICENSE). The data remain under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
