# Build Smarter Ecosystems --- Development Rules & Submission Compliance

> Purpose: A strict development and submission checklist. This document
> distinguishes official challenge requirements from recommended
> engineering practices. Source: Official problem statement, *Campus &
> Industries \| Build Smarter Ecosystems*.

## 1. Non-negotiable official requirements

These requirements are explicitly stated in the challenge brief. Treat
them as release blockers.

  -----------------------------------------------------------------------
  Requirement                         Mandatory condition
  ----------------------------------- -----------------------------------
  Domain                              Solve a real-world problem in
                                      either a Campus Environment or an
                                      Industrial/Business Environment.

  Application                         Build a functional website, web
                                      application, Streamlit application,
                                      interactive dashboard, or another
                                      suitable application.

  Functionality                       Demonstrate meaningful
                                      functionality and practical
                                      usability. A static website or
                                      UI-only prototype is insufficient.

  Deployment                          Provide a working public
                                      application link.

  GitHub visibility                   Repository must be PUBLIC.

  Repository size                     Repository must be LESS THAN 10 MB.
                                      Exactly 10 MB is not compliant.

  Branch count                        Repository must contain ONLY ONE
                                      branch.

  Git setup                           Git and GitHub must be configured
                                      before development.

  Submission attempts                 Maximum TWO submission attempts.

  Source code                         Submit complete source code.

  README                              Explain chosen vertical, identified
                                      problem, proposed solution,
                                      approach and logic, technology
                                      stack, working methodology, and
                                      assumptions.

  Compliance                          Non-compliance may result in
                                      disqualification or the submission
                                      not being evaluated.
  -----------------------------------------------------------------------

### Required submission items

1.  Public GitHub repository URL.
2.  Working public deployment URL.
3.  Complete source code.
4.  `README.md` containing the required project explanation.

**Do not submit until every mandatory item has been verified.**

## 2. Problem-selection rules

### MUST DO

-   Select one clear, real-world problem.
-   Identify target users and the environment where the problem occurs.
-   Explain the current process and why it is inefficient, costly, slow,
    error-prone, wasteful, or difficult.
-   Define measurable improvements the application is intended to
    produce.
-   Keep the problem aligned with the Campus or Industrial/Business
    vertical.
-   Validate important assumptions with users, credible evidence, or
    clearly labelled test scenarios.
-   Explain the problem and solution in language a non-technical
    evaluator can understand.

### MUST NOT DO

-   Do not choose a problem only because an AI model can be added.
-   Do not present a generic chatbot, dashboard, CRUD app, or management
    portal as innovative without explaining the underlying problem and
    improvement.
-   Do not invent user interviews, partnerships, statistics, customer
    demand, or real-world results.
-   Do not claim a problem is new or unsolved without checking existing
    solutions and research.
-   Do not promise impact percentages before measuring them.
-   Do not build unrelated features that weaken the core solution.
-   Do not confuse a broad theme with a well-defined problem.

## 3. Product and functionality rules

### MUST DO

-   Build an end-to-end working workflow for the core use case.
-   Ensure user actions cause real application behaviour and meaningful
    state changes.
-   Implement the essential business logic, algorithm, automation,
    analytics, or decision-making that addresses the problem.
-   Validate inputs and handle invalid, missing, duplicate, and
    boundary-case data.
-   Provide clear success, failure, loading, and empty states.
-   Test the complete workflow with realistic scenarios.
-   Label sample, synthetic, and simulated data clearly.
-   Ensure the deployed application works without requiring the
    evaluator to run it locally.

### MUST NOT DO

-   Do not submit a static landing page as the application.
-   Do not submit a UI-only prototype with non-functional controls.
-   Do not include buttons, forms, filters, charts, or navigation that
    appear functional but do nothing.
-   Do not hardcode fake successful results and present them as real
    calculations or live operations.
-   Do not display fabricated analytics as actual operational data.
-   Do not claim an algorithm, model, integration, or feature works
    unless it has been implemented and tested.
-   Do not leave the main workflow unfinished and hide it behind
    polished UI.

## 4. AI, algorithms and intelligent functionality

The challenge permits AI, automation, analytics, algorithms, and other
technologies wherever they add genuine value. It does not require AI.

### MUST DO

-   Use the simplest reliable method that solves the problem.
-   Explain the inputs, processing, and outputs of each important
    algorithm or AI component.
-   Prefer deterministic algorithms or optimization methods when they
    are more appropriate than an AI model.
-   Evaluate predictions, classifications, recommendations, or
    optimization results against suitable baselines.
-   State assumptions, constraints, limitations, and data sources.
-   Keep human review or approval for consequential decisions where
    appropriate.
-   Separate measured results from simulated results.

### MUST NOT DO

-   Do not add an LLM merely to make the project appear AI-powered.
-   Do not call a rule-based workflow machine learning.
-   Do not present predictions as facts or recommendations as guaranteed
    outcomes.
-   Do not claim model accuracy without a defined test set and
    evaluation method.
-   Do not claim optimization superiority without equivalent baseline
    comparisons.
-   Do not allow data leakage between training and test data.
-   Do not expose API keys, credentials, private datasets, or secrets in
    source code.
-   Do not let an AI model make high-impact decisions without
    appropriate safeguards and oversight.

## 5. Git and GitHub rules

### MUST DO

-   Configure Git and GitHub before development.
-   Create one public GitHub repository.
-   Keep exactly one branch in the repository.
-   Commit changes regularly to that same branch.
-   Push the complete project source code.
-   Check repository size before submission; it must remain below 10 MB.
-   Include an appropriate `.gitignore`.
-   Verify that the public repository opens without special access.
-   Ensure the README and source code correspond to the deployed
    version.

### MUST NOT DO

-   Do not create or retain a second branch.
-   Do not make the repository private.
-   Do not exceed the 10 MB repository limit.
-   Do not commit virtual environments such as `.venv/` or `venv/`.
-   Do not commit `node_modules/`, build output, caches, temporary
    files, or unnecessary generated files.
-   Do not commit large datasets, model weights, binaries, or media
    assets unless essential and the repository remains below the limit.
-   Do not commit `.env` files, passwords, access tokens, private keys,
    or service-role credentials.
-   Do not assume a local commit means the latest code has been pushed.

### Suggested `.gitignore`

Adapt this to the chosen stack:

``` gitignore
.env
.env.*
!.env.example

.venv/
venv/
__pycache__/
*.py[cod]
.pytest_cache/
.mypy_cache/

node_modules/
.next/
dist/
build/
coverage/

.DS_Store
Thumbs.db
*.log
```

Do not blindly ignore files that the project actually needs. Keep source
files and only the assets required to build and run the application.

## 6. Repository size and one-branch verification

Run these checks from the project directory.

### Current branch

``` bash
git branch --show-current
```

### Local branches

``` bash
git branch
```

There should be exactly one local branch.

### Remote branches

``` bash
git branch -r
```

There should be exactly one remote branch.

### Git object storage

``` bash
git count-objects -vH
```

Also inspect the repository on GitHub and confirm its reported size is
below 10 MB. Do not rely only on the current working-folder size: Git
history and tracked files matter too.

### List tracked files

``` bash
git ls-files
```

Inspect suspiciously large files. Deleting a large file from the latest
working tree may not remove it from Git history. Correct the history
carefully and verify the resulting public repository.

**Note:** The official brief requires one branch but does not prescribe
its name. `main` is a practical convention, not an explicitly stated
challenge rule.

## 7. Security and privacy rules

These are recommended engineering safeguards for a public, deployable
application.

### MUST DO

-   Store secrets in deployment environment variables.
-   Provide an `.env.example` with placeholder variable names only.
-   Validate and sanitize user input on the server.
-   Apply authentication and authorization for private or administrative
    actions.
-   Restrict database permissions to the minimum necessary.
-   Avoid collecting personal information the application does not need.
-   Use synthetic or anonymized data for public demonstrations unless
    permission to use real data has been obtained.
-   Validate file type, size, and content for uploads.
-   Handle errors without exposing stack traces, secrets, or database
    details.

### MUST NOT DO

-   Never publish passwords, API keys, database URLs containing
    credentials, tokens, or private keys.
-   Never expose a database service-role key in frontend code.
-   Do not upload personal, confidential, institutional, employee,
    student, patient, or customer data without appropriate
    authorization.
-   Do not expose administrator routes or privileged operations to
    ordinary users.
-   Do not rely only on client-side validation.

## 8. Deployment rules

### MUST DO

-   Deploy the application to a public URL.
-   Test the URL in a private/incognito browser session or a browser
    without the developer's login session.
-   Verify the main workflow on the deployed version.
-   Configure required environment variables on the hosting platform.
-   Check frontend-to-backend communication, database connectivity,
    authentication, and uploads where applicable.
-   Ensure the hosting service and required external services are
    available during evaluation.
-   Provide clear demo instructions and sample credentials if login is
    required. Use a dedicated demo account with limited permissions.

### MUST NOT DO

-   Do not submit a localhost URL.
-   Do not submit a preview URL that requires the developer to log in.
-   Do not assume a successful deployment build proves the application
    works.
-   Do not leave broken APIs, missing environment variables,
    inaccessible database policies, or failed authentication flows.
-   Do not depend on local files, a local database, or a local model
    unavailable in production.
-   Do not expose production credentials in the README or demo
    instructions.

## 9. Testing and quality rules

### MUST DO

Test at least: - First-time user workflow. - Main successful workflow. -
Invalid and incomplete inputs. - Empty database or no-results state. -
Duplicate submissions where relevant. - Boundary conditions and capacity
constraints. - Network/API failure. - Unauthorized access to protected
operations. - Desktop and mobile usability. - Public deployment after
the final push.

For optimization or analytical projects, also test: - Feasibility of
generated solutions. - Satisfaction of all hard constraints. - Objective
values and calculation correctness. - Baseline comparisons on identical
input scenarios. - Runtime as problem size increases. - Repeated runs
when randomness or uncertainty is involved.

### MUST NOT DO

-   Do not test only the happy path.
-   Do not call a solution valid if it violates a hard constraint.
-   Do not compare algorithms using different scenarios or unfair
    settings.
-   Do not report simulated performance as a real-world measured
    improvement.
-   Do not ignore failed tests because the interface looks correct.

## 10. README.md requirements

The README must explain these seven items: 1. Chosen vertical. 2.
Identified problem. 3. Proposed solution. 4. Approach and logic. 5.
Technology stack. 6. Working methodology. 7. Assumptions.

Recommended additional sections: - Project name and short description. -
Implemented capabilities. - System architecture. - Setup and
installation instructions. - Required environment variables, with
placeholders only. - How to run locally. - Public deployment URL. - Demo
workflow and sample-data explanation. - Algorithm or AI methodology. -
Testing and evaluation results. - Limitations and future work. -
Screenshots, if useful.

Do not claim features, partnerships, deployments, accuracy, savings,
users, or impact that do not exist. Do not invent performance numbers.
Do not omit important assumptions or limitations. Never include secrets
or private data.

## 11. Submission-attempt protection

The challenge permits a maximum of two submission attempts. Treat them
as scarce.

Before using an attempt: - \[ \] Confirm the project aligns with the
selected vertical. - \[ \] Confirm the application is functional, not
UI-only. - \[ \] Confirm the public deployment URL works. - \[ \]
Confirm the GitHub repository is public. - \[ \] Confirm repository size
is below 10 MB. - \[ \] Confirm exactly one branch exists. - \[ \]
Confirm Git and GitHub are configured. - \[ \] Confirm complete source
code is pushed. - \[ \] Confirm the README contains every required
explanation. - \[ \] Test the deployed application in a clean browser
session. - \[ \] Check for secrets, private data, broken links, and
unfinished functionality. - \[ \] Keep evidence of the final repository
and deployment state.

Do not spend an attempt to test whether an incomplete project is
accepted.

## 12. Final release checklist

### Official compliance

-   [ ] Real-world Campus or Industrial/Business problem selected.
-   [ ] Functional software application built.
-   [ ] Meaningful interactions and practical functionality
    demonstrated.
-   [ ] Public deployment link works.
-   [ ] GitHub repository is public.
-   [ ] Repository size is less than 10 MB.
-   [ ] Exactly one repository branch exists.
-   [ ] Git and GitHub configured before development.
-   [ ] No more than two submission attempts used.
-   [ ] Complete source code included.
-   [ ] README explains all seven required areas.

### Engineering quality

-   [ ] Core workflow works end to end.
-   [ ] Main algorithm or business logic is implemented.
-   [ ] Inputs are validated.
-   [ ] Errors are handled.
-   [ ] Important constraints are tested.
-   [ ] Security basics are implemented.
-   [ ] No secrets are committed.
-   [ ] No unnecessary large files are committed.
-   [ ] Deployed application tested independently.
-   [ ] Claims and metrics are supported by evidence.

## 13. Official rules vs recommended practices

**Explicitly stated in the official challenge brief:** - Campus or
Industrial/Business problem domain. - Functional application. -
Meaningful functionality and practical usability. - Public deployment
link. - Public GitHub repository. - Repository below 10 MB. - Exactly
one branch. - Git and GitHub configured before development. - Maximum
two submission attempts. - Complete source code. - README covering the
specified project information.

**Recommended engineering practices in this document, not additional
official rules:** - Specific `.gitignore` entries. - Testing scenarios
and security controls. - Baseline comparisons and evaluation methods. -
Demo-account practices. - README sections beyond the required content. -
Use of a `main` branch. - Avoiding unnecessary frameworks, AI features,
or large assets.

If organizers publish a more detailed submission guide or later
clarification, follow the latest official instructions. Do not treat a
recommendation here as an organizer-imposed rule.

## Golden rule

**Build a real solution to a real problem. Make the core workflow work.
Prove the value with evidence. Keep the repository compliant. Deploy and
test the actual application.**

A visually impressive interface cannot compensate for a non-functional
application, and an innovative concept cannot compensate for missing
mandatory submission requirements.
