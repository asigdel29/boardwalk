# Deploy

This document gives the procedures for the public site.

## From a change to the site

~~~mermaid
flowchart LR
  BRANCH["Branch"] --> PR["Pull request"]
  PR --> CHECK["GitHub: check and evidence"]
  PR --> CI["Vercel CI: build and test"]
  PR --> PREVIEW["Vercel: preview"]
  CHECK --> OWNER{"The owner looks at it"}
  CI --> OWNER
  PREVIEW --> OWNER
  OWNER -->|merge| MAIN["main"]
  MAIN --> SITE["Vercel: build, test, public site"]
~~~

`vercel.json` has the settings: the build, the tests, the security headers, the cache and the life of the relay. If a test fails, Vercel does not publish the build, and the old version stays.

## Set up Vercel

1. Import the repository in Vercel.
2. Switch on Web Analytics and Speed Insights. They count visits and measure loading times without cookies.
3. Let the build read the system environment variables. The error log then shows the version.

## Set up PostHog

The site works without PostHog. Without a key, it records no visits and asks no question.

1. Create a project for this game in the United States region of PostHog.
2. Switch on the recording of visits.
3. Switch on the setting that discards IP addresses.
4. Copy the project key. It starts with `phc_`.
5. Set `VITE_POSTHOG_KEY` to this key in the environment variables of the Vercel project.
6. Deploy again, because the build reads the key.
7. Open the site, give a yes, and make sure that the visit appears in PostHog.

Do not write the key in a file of this repository.

## Read the errors

1. Open the project in Vercel, and select **Logs**.
2. Search for `page error`.

Each line has the name, the text, the stack and the version of the error. If `VITE_POSTHOG_KEY` is there, the same errors are also in the error tracking of PostHog.

## Repair a bad release

1. Open **Deployments** in the Vercel project.
2. Select the last good deployment of `main`.
3. Select **Instant Rollback**.
4. Make a pull request that corrects the cause.
5. After the merge, promote the new deployment. Vercel does not do this alone after a rollback.

## Watch the cost

1. Open **Usage** in Vercel one time a week.
2. Look at **Provisioned Memory** and **Fast Origin Transfer**. The relay uses both, and `relay.md` gives the expected values.
3. If the traffic is near its limit, make `CROWD` in `api/world.ts` smaller.
4. If the memory is near its limit, make `IDLE` in `src/net.ts` smaller, or change to a paid plan.
