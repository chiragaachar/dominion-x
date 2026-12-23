> Historical v4.0 brief. The 23 December 2026 revision authorizes a Pine-compatible editor, custom indicator execution, visual strategy rules, backtesting and simulated paper accounts. Live execution, dedicated ICT/SMC features, journals and personal analytics remain outside the product. Use [current scope](IMPLEMENTATION_CHECKLIST.md) and [simulation semantics](SCRIPTING.md) for implementation.

# PROJECT: DOMINION X v4.0

Build, test and deploy a production-grade professional financial charting and market analysis platform named **Dominion X**, powered by ICT Dominions.

The application is intended for our private trading community. It must provide professional real-time charting, drawing tools, standard technical indicators, historical bar replay and manual market analysis capabilities.

Create an original, premium and visually distinct user interface.

Build directly toward v4.0. Internally divide development into milestones, but do not reduce the final scope to a basic MVP.

Do not implement Pine Script, automated strategy builders, automated backtesting or trading execution.

Take responsibility for the complete development process, including frontend, backend, database, infrastructure configuration, source control, deployment, testing and documentation.

# 1. EXISTING PROJECT AND INFRASTRUCTURE

We have already developed and successfully tested ICT Dominions Exness Market Data Lab v1.4.

Retrieve the latest source code from my ChatGPT Library:

`ICT-Dominions-Exness-Lab-v1.4.zip`

The existing implementation has successfully tested:

- Exness API gateway discovery
- Signed API authentication
- Historical candle retrieval
- Instrument discovery
- Live Python WebSocket tick reception
- API rate limit discovery

Previous Node.js WebSocket implementations encountered connection failures.

The Python WebSocket implementation successfully received genuine live Exness market data locally and on Vercel.

Reuse and improve this verified Python implementation rather than unnecessarily rewriting the authentication and WebSocket connection logic.

Official Exness API documentation:

https://www.exness-api.com/

Connected accounts:

- GitHub: chiragaachar
- Vercel: chiragaachar
- Supabase: chirag's Org
- Railway: chiragaachar

All four connections have previously been verified.

Verify current access before creating resources.

Keep the existing Exness diagnostic website and its infrastructure untouched.

Create Dominion X as an independent project.

# 2. TECHNOLOGY STACK

Use the following recommended technologies unless a verified technical limitation requires an alternative.

## Frontend

- Next.js
- React
- TypeScript
- Tailwind CSS
- Lightweight Charts
- Custom Canvas-based drawing engine
- Web Workers
- IndexedDB for appropriate local caching
- Progressive Web App architecture

## Backend

- Python
- FastAPI
- Persistent WebSocket connections
- REST APIs
- Market data aggregation engine
- Technical indicator calculation engine
- Background alert processing engine

## Database

- Supabase PostgreSQL
- Supabase Auth
- Supabase Storage where appropriate
- PostgreSQL Row Level Security

## Infrastructure

- GitHub for private source control
- Vercel for frontend hosting and application APIs
- Railway for persistent Python market data processing

Use modular, scalable and maintainable architecture.

Use stable and compatible dependency versions.

Review dependencies and their licenses.

Avoid unnecessary dependencies and infrastructure services.

Start with free plans wherever appropriate.

Do not activate paid infrastructure, subscriptions or services without my explicit approval.

# 3. SUPPORTED INSTRUMENTS

Support exactly these 11 trading instruments.

## Precious metals

- XAUUSD
- XAGUSD

## Cryptocurrencies

- BTCUSD
- ETHUSD

## Major forex pairs

- EURUSD
- GBPUSD
- USDJPY
- USDCHF
- USDCAD
- AUDUSD
- NZDUSD

Do not include stocks, indices or additional instruments.

Verify the availability and exact account-specific symbol identifiers of all 11 instruments through the Exness API.

# 4. MARKET DATA ENGINE

Implement:

- Genuine live Exness WebSocket prices
- Historical OHLC candlestick data
- Exness gateway discovery
- Signed API authentication
- Automatic reconnection
- Exponential reconnect backoff
- Market open and closed status
- Historical candle lazy loading
- Historical data caching
- Duplicate tick prevention
- Out-of-order tick handling
- Missing data detection
- Timestamp normalization
- Real-time candle formation
- Price precision management
- API rate limit management
- Connection monitoring
- Heartbeat monitoring
- Server-side candle aggregation
- Efficient broadcasting to authenticated users

Display clear connection states:

- Connecting
- Live
- Market closed
- Reconnecting
- Disconnected
- Stale data
- Market data unavailable

Use a shared upstream Exness connection or minimum necessary number of connections, where authorized, instead of opening a separate Exness connection for every community member.

Use a consistent documented source price for historical and real-time candles.

Store genuine incoming ticks where permitted to support seconds-based historical charts.

Never fabricate ticks, historical candles or market prices.

Do not reconstruct historical seconds-based candles from minute OHLC data alone.

Never present stale prices as current live prices.

Check instrument-specific market availability rather than relying only on generic forex market hours.

Verify Exness permissions for community market data distribution, caching and historical data storage before enabling community-wide access.

# 5. PROFESSIONAL CHARTING ENGINE

Implement:

- Candlestick charts
- Line charts
- Heikin Ashi charts
- Real-time candle updates
- Smooth chart panning
- Horizontal chart zoom
- Vertical chart zoom
- Unlimited scrolling within available history
- Historical data lazy loading
- Crosshair
- OHLC display
- Price axis
- Time axis
- Auto-scale
- Linear price scale
- Logarithmic price scale
- Percentage price scale
- Candle countdown timer
- Trading session separators
- Fullscreen mode
- Chart screenshots
- Dark theme
- Light theme
- Custom bullish candle colours
- Custom bearish candle colours
- Custom candle wick and border colours
- Custom chart background colours
- Custom grid colours
- Configurable grid visibility
- Favourite timeframes

## Seconds-based timeframes

- 1 second
- 5 seconds
- 10 seconds
- 15 seconds
- 30 seconds
- 45 seconds

## Minute-based timeframes

- 1 minute
- 2 minutes
- 3 minutes
- 5 minutes
- 10 minutes
- 15 minutes
- 20 minutes
- 30 minutes
- 45 minutes

## Hour-based timeframes

- 1 hour
- 2 hours
- 3 hours
- 4 hours
- 6 hours
- 8 hours
- 12 hours

## Higher timeframes

- Daily
- Weekly
- Monthly

## Custom timeframes

Allow users to create custom second, minute, hour, day, week and month intervals wherever genuine underlying data supports accurate aggregation.

Enable historical seconds-based candles only when actual historical tick or seconds-based data is available.

Use UTC timestamps internally.

Support configurable user-facing time zones.

Optimize chart rendering for large historical datasets.

# 6. DRAWING TOOLS

Create a professional interactive drawing engine.

## Line tools

- Trend line
- Horizontal line
- Horizontal ray
- Vertical line
- Parallel channel

## Geometric tools

- Rectangle
- Ellipse

## Fibonacci tools

- Fibonacci retracement
- Fibonacci extension
- Fibonacci time zones

## Measurement tools

- Long position drawing tool
- Short position drawing tool
- Risk-to-reward calculator
- Price range measurement
- Date range measurement

## Annotation tools

- Brush
- Freehand drawing
- Arrow annotations
- Text annotations

## Drawing management

- Magnet mode
- Lock drawings
- Hide drawings
- Select drawings
- Move drawings
- Resize drawings
- Edit drawings
- Duplicate drawings
- Delete drawings
- Delete all drawings
- Undo
- Redo
- Drawing templates
- Save drawings per instrument

Support customization of:

- Drawing colours
- Opacity
- Line thickness
- Line styles
- Text labels
- Font sizes
- Fibonacci levels

Drawings must remain accurately anchored to timestamps and price levels when users zoom, scroll, switch timeframes, reload the application or change devices.

Magnet mode must correctly snap to applicable candle price levels.

Long and short position tools are visual analysis tools only.

They must not calculate position sizes, simulate orders or execute trades.

# 7. STANDARD TECHNICAL INDICATORS

Implement a modular technical indicator engine.

## Moving averages

- Simple Moving Average (SMA)
- Exponential Moving Average (EMA)
- Weighted Moving Average (WMA)
- Hull Moving Average (HMA)
- Double Exponential Moving Average (DEMA)
- Triple Exponential Moving Average (TEMA)
- Smoothed Moving Average (SMMA)

## Momentum indicators

- Relative Strength Index (RSI)
- MACD
- Stochastic Oscillator
- Stochastic RSI
- Momentum
- Rate of Change (ROC)
- Commodity Channel Index (CCI)
- Williams %R

## Volatility indicators

- Bollinger Bands
- Average True Range (ATR)
- Keltner Channels
- Donchian Channels
- Standard Deviation

## Trend indicators

- Average Directional Index (ADX)
- Directional Movement Index (DMI)
- Supertrend
- Ichimoku Cloud
- Parabolic SAR
- Aroon

## Volume-based indicators

Implement these only when suitable genuine volume data is available:

- Volume
- Volume Moving Average
- VWAP
- On-Balance Volume (OBV)
- Money Flow Index (MFI)

If only tick volume is available, identify it clearly.

Never represent tick volume as actual exchange-traded volume.

## Indicator functionality

- Searchable indicator library
- Favourite indicators
- Multiple indicators on one chart
- Overlay indicators
- Separate indicator panels
- Resizable indicator panels
- Custom indicator settings
- Configurable indicator parameters
- Custom indicator colours
- Indicator visibility controls
- Multi-timeframe indicators
- Save indicator configurations
- Indicator templates
- Import and export indicator settings
- Community sharing of indicator templates

Indicators must update correctly as live candles form.

Multi-timeframe indicators must use accurate data alignment.

Avoid future data leakage and look-ahead bias.

Do not include built-in ICT or SMC indicators.

Do not include Pine Script or arbitrary executable custom indicators.

# 8. HISTORICAL BAR REPLAY

Implement a complete manual historical bar replay system.

Features:

- Select a historical replay start date
- Select a replay starting candle
- Play
- Pause
- Adjustable playback speed
- Forward one candle at a time
- Restart replay
- Exit replay
- Custom timeframe replay
- Drawing tools during replay
- Standard indicators during replay
- Future candle hiding
- Accurate indicator recalculation
- Replay progress display

Support playback speeds:

- 0.5x
- 1x
- 2x
- 5x
- 10x
- 20x

Prevent future candle leakage and look-ahead bias.

Replay must operate exclusively on genuine available historical market data.

Keep replay state independent of live market state.

Allow users to perform manual historical market analysis using drawing tools and indicators.

Do not include automated backtesting, strategy testing, paper trading or virtual order execution.

# 9. WORKSPACE AND WATCHLISTS

Implement:

- Categorized watchlist
- Instrument search
- Latest price
- Percentage price change
- Favourite instruments
- Favourite timeframes
- Single-chart layout
- Two-chart layout
- Four-chart layout
- Eight-chart layout
- Synchronized charts
- Synchronized crosshairs
- Configurable instrument synchronization
- Configurable timeframe synchronization
- Save chart layouts
- Restore chart layouts
- Chart settings
- Keyboard shortcuts
- Mobile-responsive interface
- Tablet-responsive interface
- Installable Progressive Web App

Watchlist categories:

- Metals
- Cryptocurrencies
- Forex majors
- Favourites

Optimize multi-chart rendering for performance.

On smaller screens, provide usable alternatives to dense desktop layouts.

# 10. AUTHENTICATION AND CLOUD STORAGE

Implement secure Supabase authentication and database architecture.

Features:

- User registration
- User login
- Logout
- Email verification
- Password reset
- User profiles
- Admin-controlled community access
- Pending membership approval
- User suspension
- User preferences
- Cloud-saved watchlists
- Cloud-saved favourite instruments
- Cloud-saved favourite timeframes
- Cloud-saved chart layouts
- Cloud-saved drawings
- Cloud-saved indicator settings
- Cloud-saved indicator templates
- Cloud-saved alert configurations
- Cross-device synchronization

Create separate administrator and member roles.

Use PostgreSQL Row Level Security and appropriate database permissions.

Each user must only access their own private information unless they explicitly share it.

Unapproved members must not be able to access protected charts, market data, application APIs or WebSocket connections.

Suspended members must lose access to protected resources, including existing WebSocket sessions.

# 11. ADMINISTRATOR DASHBOARD

Implement a secure administrator dashboard.

Features:

- View registered users
- Approve pending members
- Reject membership requests
- Suspend members
- Restore suspended members
- Manage member permissions
- View registration dates
- View member counts
- View relevant platform usage
- Monitor market data connection health
- Monitor backend health

Do not expose administrator functions to regular members.

Do not allow users to assign themselves administrator privileges.

Configure the initial administrator account securely.

Do not create any Exness API credential input or broker connection settings inside the administrator dashboard.

# 12. PRICE AND INDICATOR ALERTS

Implement:

- Price crossing above a specified level
- Price crossing below a specified level
- Price reaching a specified level
- Indicator threshold alerts
- Indicator crossover alerts
- Indicator crossunder alerts
- Enable alerts
- Disable alerts
- Edit alerts
- Delete alerts
- Alert history
- One-time alerts
- Recurring alerts
- In-app notifications
- Browser notifications where supported
- Background server-side alert evaluation

Alerts must continue to be evaluated when users close the website, provided the backend is running and genuine market data is available.

Implement persistent alert configurations.

Prevent duplicate notifications.

Alerts are informational only and must never trigger orders or trades.

# 13. ECONOMIC CALENDAR

Implement an economic calendar using a legitimate and appropriately licensed data provider.

Include:

- Event date
- Event time
- Currency
- Event title
- Impact level
- Previous value
- Forecast value
- Actual value
- Currency filtering
- Impact filtering
- Date filtering
- User time zone support

Do not fabricate economic events or data.

Request approval before activating any paid data provider.

# 14. FINANCIAL NEWS FEED

Implement:

- Recent forex news
- Gold and silver news
- Cryptocurrency news
- Currency-related news
- Publication timestamps
- Original source names
- Original article links
- Instrument-related filtering

Use legitimate and appropriately licensed sources.

Respect provider usage restrictions.

Do not fabricate news articles, headlines or market events.

# 15. FOREX MARKET SESSION CLOCK

Implement:

- Sydney session
- Tokyo session
- London session
- New York session
- Active session status
- Session opening countdown
- Session closing countdown
- Session overlaps
- Configurable time zones
- Automatic daylight saving time adjustments

Keep forex session information distinct from instrument-specific Exness market availability.

# 16. COMMUNITY SHARING

Allow approved members to share:

- Standard indicator templates
- Indicator configurations
- Chart layouts
- Drawing templates

Require explicit sharing permission.

Allow users to keep their settings and drawings private.

Do not allow arbitrary executable code or custom scripts.

# 17. EXPLICITLY EXCLUDED FEATURES

Do not implement any of the following:

- Pine Script runtime
- Pine Script compiler
- Pine Script editor
- Pine Script syntax highlighting
- Pine Script autocomplete
- Custom executable indicators
- Custom executable scripts
- Rule-based strategy builder
- Automated strategy execution
- Strategy tester
- Automated historical backtesting
- Strategy profit and loss reports
- Win rate reports
- Profit factor reports
- Equity curves
- Maximum drawdown reports
- Simulated trade history
- Virtual order execution
- Paper trading accounts
- Position sizing
- Commission settings
- Slippage settings
- Stop-loss simulation
- Take-profit simulation
- CSV export of backtesting results
- Trading journal
- Live bid display
- Live ask display
- Live spread display
- Area charts
- OHLC bar charts
- Renko charts
- Built-in ICT indicators
- Built-in SMC indicators
- Stocks
- Indices
- Additional trading instruments
- Real-money order execution
- Deposits
- Withdrawals
- Broker account transfers
- In-website Exness API key configuration
- In-website broker account connection

Do not introduce unwanted features without my approval.

# 18. USER INTERFACE AND BRANDING

Brand name: **DOMINION X**

Subtitle: **Powered by ICT Dominions**

Create a premium professional financial terminal aesthetic.

Design requirements:

- Original and visually distinct interface
- Dark theme as default
- Optional light theme
- Compact professional toolbars
- Large chart workspace
- Collapsible watchlist
- Organized drawing toolbar
- Indicator settings panel
- Bar replay controls
- Economic calendar panel
- Financial news panel
- Alert panel
- Market session clock
- Clean typography
- Consistent iconography
- Professional candlestick colours
- Responsive interface
- Smooth interactions
- Minimal unnecessary animations
- No excessive decorative text
- No unnecessary empty space

Create an original Dominion X logo and application icon.

Prioritize chart visibility, usability and performance.

Do not create an exact visual copy of another proprietary charting platform.

# 19. EXNESS API CREDENTIAL CONFIGURATION

This section is mandatory.

All Exness credentials must be configured securely inside the Railway backend service using server-side environment variables.

Use the following exact environment variable names:

- EXN_API_KEY
- EXN_PRIVATE_KEY
- EXN_ACCOUNT_ID
- EXN_DISCOVERY_BASE_URL

The default discovery base URL should be:

`https://api.exness.com`

Verify it against the existing tested implementation and official Exness documentation.

After deployment, provide the exact Railway dashboard link and instructions for entering these variables.

The expected configuration location is:

Railway Dashboard → Dominion X Project → Production Environment → Market Data Backend → Variables

Where supported, instruct me to seal sensitive variables after configuring them.

Never ask me to paste credentials into ChatGPT.

Never create any of the following inside Dominion X:

- API key input field
- Private key input field
- Exness account number input field
- Exness broker connection form
- Exness credential setup wizard
- Broker connection settings page
- API credential configuration inside the administrator dashboard

Community members must only need their Dominion X authentication credentials.

They must not be required to have an Exness account or API key, subject to Exness authorizing the shared data arrangement.

Do not duplicate private Exness credentials into the frontend.

If credentials have not yet been configured, the application should display a generic market data unavailable status.

Do not fabricate market prices while waiting for credentials.

Once I configure the variables, deploy the changes and verify:

- Gateway discovery
- Signed authentication
- WebSocket handshake
- Actual live tick reception
- Historical candle retrieval
- Availability of all 11 instruments
- Automatic reconnection
- Authenticated market data broadcasting

Never declare live market data working before observing successful live tests.

# 20. SECURITY REQUIREMENTS

Never expose Exness credentials to:

- Browsers
- Client-side JavaScript
- GitHub repositories
- Application logs
- Public APIs
- Network responses
- Browser storage
- Frontend configuration files
- Public environment variables
- Error messages

Store private credentials exclusively in secure server-side environment variables.

Use read-only Exness credentials with the minimum necessary permissions.

Use Supabase publishable keys only where frontend access is intended.

Keep Supabase service-role keys, database credentials and any other private backend secrets server-side.

Implement:

- Server-side authentication
- Secure session handling
- Role-based access control
- Authenticated WebSocket connections
- PostgreSQL Row Level Security
- Input validation
- API rate limiting
- Cross-site scripting protection
- CSRF protection where applicable
- Content Security Policy
- Restricted CORS
- Secure HTTP headers
- Secret redaction in application logs
- Dependency vulnerability checks
- Protection against unauthorized resource access
- Protection against cross-user data access

Verify administrator permissions server-side.

Verify membership approval before granting access to private market data.

Never execute Exness trading, deposit, withdrawal or transfer endpoints.

# 21. PERFORMANCE AND RELIABILITY

Design the platform to serve multiple community members simultaneously.

Implement:

- Shared market data connections where permitted
- Efficient historical candle caching
- Batched historical data requests
- Efficient WebSocket broadcasting
- Automatic backend reconnection
- Optimized chart rendering
- Lazy loading of historical candles
- Lazy loading of heavy UI modules
- Web Workers for expensive indicator calculations
- Database indexing
- API rate limit enforcement
- Memory management
- Graceful error handling
- Backend health monitoring
- Connection recovery
- Persistent alert evaluation

Avoid repeatedly requesting identical historical data from Exness.

Configure tick retention and cache limits based on broker permissions, storage capacity and approved hosting costs.

Do not assume unlimited free hosting, database storage or market data availability.

# 22. PWA AND MOBILE EXPERIENCE

Make Dominion X installable as a Progressive Web App.

Implement:

- Web application manifest
- Service worker
- Original application icons
- Installable desktop experience
- Installable Android experience
- Compatible iOS home-screen experience
- Touch-friendly chart controls
- Responsive layouts
- Mobile watchlist
- Mobile drawing controls
- Mobile indicator settings
- Optimized mobile performance
- Offline application shell

When offline, clearly indicate that live market data is unavailable.

Never present cached prices as current live prices.

Prevent private user data from remaining accessible to other users after logout.

# 23. AUTOMATIC INFRASTRUCTURE CREATION

Take responsibility for configuring the complete infrastructure using the connected GitHub, Vercel, Supabase and Railway services.

Do not merely give deployment instructions when actual deployment operations are available through the connected services.

## GitHub

Create a new private repository named:

`dominion-x`

Under the connected GitHub account:

`chiragaachar`

Store:

- Frontend source code
- Backend source code
- Database migrations
- Configuration templates
- Automated tests
- CI/CD workflows
- Deployment documentation
- Project documentation

Configure appropriate `.gitignore` rules.

Do not commit sensitive environment files or secrets.

Use regular commits and version control throughout development.

## Vercel

Create a separate Vercel project named:

`dominion-x`

Use an available alternative name only if necessary.

Connect it to the private GitHub repository.

Configure:

- Next.js frontend deployment
- Build settings
- Correct root directory
- Environment variables
- Production branch
- Preview deployments
- Automatic deployments
- Production URL
- HTTPS
- Appropriate application security settings

Do not overwrite the existing Exness diagnostic project.

## Railway

Create a separate Railway project named:

`Dominion X`

Create the persistent market data backend service.

Connect the backend service to the GitHub repository.

Configure:

- Python runtime
- FastAPI
- Correct backend root directory
- Build and startup commands
- Persistent WebSocket market data service
- Historical data API
- Authenticated WebSocket broadcasting
- Automatic reconnection
- Background alert processing
- Health checks
- Restart behavior
- Environment variables
- Public HTTPS/WSS endpoint

Configure the service to remain operational according to the approved hosting plan.

Do not enable services that incur charges without my approval.

## Supabase

Create a separate Supabase project named:

`dominion-x`

Configure:

- PostgreSQL database
- User authentication
- User profiles
- Membership approval system
- Admin and member roles
- User preferences
- Watchlists
- Favourite instruments
- Favourite timeframes
- Chart layouts
- Drawings
- Indicator settings
- Indicator templates
- Alert configurations
- Notification history
- Community template sharing
- Database migrations
- Database indexes
- Row Level Security
- Database permissions
- Appropriate storage

Select an infrastructure region based on latency, reliability and availability.

Connect Vercel, Railway and Supabase securely.

# 24. AUTOMATIC DEPLOYMENT AND CI/CD

This section is mandatory.

Configure actual automatic deployments rather than relying entirely on manual deployment commands.

Use GitHub as the central source of truth.

Configure:

- Private GitHub repository
- Production branch
- Development branches
- Automated test workflows
- Frontend build verification
- Backend test verification
- TypeScript checks
- Linting
- Dependency checks
- Database migration validation
- Deployment status monitoring

Link Vercel to the frontend source in GitHub.

Link Railway to the backend source in GitHub.

Configure production deployments from the approved production branch.

Enable Railway automatic deployment and CI checks where supported.

Use appropriate branch and production safeguards so failed tests do not lead to unsafe production releases.

Configure preview deployments for testing changes without affecting production.

Ensure preview deployments do not accidentally receive production Exness credentials or unauthorized access to production data.

Use controlled database migrations that are validated before production application.

Do not automatically apply destructive database changes.

Document safe rollback procedures.

Verify automatic deployment configuration through the actual hosting dashboards or APIs.

If additional GitHub authorization is required, provide the exact authorization steps.

If any deployment capability is unavailable through connected services, explain the specific blocker and the minimum manual action required from me.

Do not treat an uploaded deployment, queued build or generated URL as a successful production release.

Verify actual deployment completion and application health.

# 25. TESTING REQUIREMENTS

Before declaring features complete, test their actual behavior.

Perform:

- Unit testing
- Integration testing
- Browser end-to-end testing
- User registration testing
- Login testing
- Email verification testing
- Administrator approval testing
- User suspension testing
- Database security testing
- Unauthorized API access testing
- Cross-user data isolation testing
- WebSocket authentication testing
- Live Exness data testing
- Historical candle accuracy testing
- All 11 instrument availability testing
- WebSocket reconnection testing
- Market closure and reopening testing
- Candle aggregation testing
- Seconds-based timeframe testing
- Custom timeframe testing
- Chart type testing
- Drawing tool testing
- Drawing persistence testing
- Risk-to-reward measurement testing
- Standard indicator accuracy testing
- Multi-timeframe indicator testing
- Multi-chart synchronization testing
- Historical bar replay testing
- Future candle leakage testing
- Alert testing
- Economic calendar integration testing
- News feed integration testing
- Cross-device synchronization testing
- Mobile responsiveness testing
- PWA installation testing
- Performance testing
- Security testing
- Automatic deployment testing
- Production deployment verification

Use genuine live and historical data for production market data verification.

Synthetic test data is allowed only in isolated development and automated testing environments.

Do not use fabricated market data, fake success messages, placeholder features or nonfunctional buttons in production.

If a feature cannot be verified because a market is closed or credentials are missing, mark it accurately as awaiting verification.

# 26. DEVELOPMENT WORKFLOW

First inspect the existing Exness v1.4 source code.

Verify the connected infrastructure.

Then establish the project architecture, repository structure, implementation plan and feature checklist.

Implement these internal milestones:

1. Inspect and reuse existing Exness integration
2. Project architecture and infrastructure
3. GitHub repository and CI/CD configuration
4. Authentication and database
5. Exness live market data backend
6. Historical market data engine
7. Professional charting engine
8. Drawing tools
9. Standard indicator engine
10. Historical bar replay
11. Watchlists and multi-chart workspaces
12. Cloud synchronization
13. Price and indicator alerts
14. Economic calendar and financial news
15. Forex market session clock
16. Administrator dashboard
17. Community template sharing
18. Mobile optimization and PWA
19. Security and performance testing
20. Frontend and backend production deployment
21. Secure Exness credential setup instructions
22. Genuine live market data verification
23. Final production testing and documentation

All milestones belong to the same Dominion X v4.0 release.

Maintain a feature checklist with the following statuses:

- Not started
- In progress
- Implemented
- Tested
- Verified in production
- Blocked

Write actual production code instead of merely describing implementation plans.

Continue systematically without unnecessary confirmations.

Pause only when:

- My approval is required for paid infrastructure
- Secure credential entry is required
- Exness data usage permission is required
- Additional service authorization is required
- An important product decision is required
- A genuine technical blocker prevents progress

Commit verified changes regularly.

If development cannot be completed within one session, save the current implementation, architecture documentation and remaining task checklist in the repository.

Make development resumable without losing work.

Do not declare the entire project complete until all required features are implemented and tested, or remaining limitations are explicitly documented.

# 27. FUTURE UPGRADE READINESS

Do not implement Pine Script, rule-based strategies or automated backtesting in v4.0.

However, keep the architecture modular so future versions can introduce these features without rebuilding the core application.

Keep:

- Indicator calculations separate from chart rendering
- Market data processing separate from UI components
- Drawing tools independent of indicator calculations
- Authentication independent of the charting engine
- Standardized candle data structures
- Standardized indicator output formats

Do not include empty Pine Script editors, strategy tester panels or placeholder scripting features.

# 28. FINAL DELIVERABLES

Provide:

- Working Dominion X v4.0 website
- Verified production deployment URL
- Private GitHub repository URL
- Railway backend project dashboard URL
- Supabase project dashboard URL
- Complete frontend source code
- Complete backend source code
- Downloadable source code backup
- Database migrations
- Environment variable documentation
- Exact Railway Exness credential setup instructions
- Automatic deployment configuration
- Deployment instructions
- Administrator guide
- User guide
- Architecture documentation
- Automated test results
- Production verification results
- Final feature completion report
- Known limitations
- Estimated approved infrastructure costs
- Recommended future upgrades

Ensure the final application never requires users to enter Exness API credentials.

All Exness API credentials must be configured exclusively in the secure Railway backend environment.

Begin development now.

Prioritize genuine functionality, security, correctness, professional design, market data accuracy, reliability and performance over apparent completion.