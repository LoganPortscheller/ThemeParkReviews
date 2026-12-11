# Theme Park Reviews

A full-stack theme park and coaster review application. The app stores parks, rides, users, and reviews in a SQLite database, and provides a React interface for managing records and filtering the displayed results.

## Features

- Create, view, update, and delete parks, rides, users, and reviews.
- Connect rides to parks and reviews to rides and users.
- Populate relationship dropdowns from database-backed API data.
- Filter parks by name/address search and minimum average review rating.
- Filter rides by name and park.
- Filter reviews by comment/name search, minimum rating, user, and ride.
- Search users by username.
- Validate required fields, foreign-key references, unique usernames, and review ratings (1–5).
- Prevent deleting parks with rides and rides/users with reviews; remove dependent records first.

## Technology

- **Python** and **Flask** — backend application and JSON API.
- **Flask-SQLAlchemy** and **SQLAlchemy** — ORM models and database access.
- **SQLite** — local relational database.
- **JavaScript**, **React**, and **Vite** — frontend application and development server.
- **Oxlint** — frontend linting.

## Requirements

- Python 3 and `pip`
- Node.js and `npm`

## Run locally

The backend and frontend run in separate terminals during development.

### 1. Set up and start Flask

From the repository root:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
flask --app app init-db
flask --app app run
```

Flask starts at `http://127.0.0.1:5000`. The `init-db` command creates the ORM tables if they do not already exist. The SQLite database is stored at `instance/coasters.db`.

On Windows PowerShell, activate the virtual environment with:

```powershell
.venv\Scripts\Activate.ps1
```

### 2. Set up and start React

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). Vite forwards requests under `/api` to Flask at `http://127.0.0.1:5000`.

Keep both development servers running while using the app. The Flask server provides the API; the Vite server serves the frontend.

## Database design

The ORM models are defined in [`app.py`](app.py).

| Table | Primary key | Fields and relationships |
| --- | --- | --- |
| `Park` | `park_id` | `name`, `address`; one park can have many rides |
| `Ride` | `ride_id` | `name`, `park_id` foreign key to `Park` |
| `User` | `user_id` | `username` (unique) |
| `Review` | `review_id` | `rating` (1–5), `comment`, `user_id` foreign key to `User`, `ride_id` foreign key to `Ride` |

Reviews are associated with rides, and each ride belongs to a park. A park's average rating is calculated from reviews for its rides.

## Indexes

The schema indexes `Ride.park_id` for filtering rides by park and `Review.user_id` for checking dependent reviews when deleting a user. The composite index on `Review(ride_id, rating)` supports joining reviews to rides for park-average calculations; its `ride_id` prefix also supports checking for reviews before deleting a ride. Primary keys are indexed automatically, and the unique username constraint already creates an index, so those do not need additional indexes.

Park, ride, and review text fields are currently filtered in the client rather than queried by the API, so indexing those text columns would add write/storage cost without helping the current database queries. Run `flask --app app init-db` after updating an existing checkout; the command idempotently creates indexes missing from existing tables as well as any missing tables.

## Transactions and isolation

Each database-backed API request runs in a SQLAlchemy transaction. The transaction covers the request's reads, validation checks, and any write, then commits when the handler returns; an exception rolls the transaction back. This keeps checks such as “does this park still exist?” and the resulting change within one unit of work.

The SQLite engine is explicitly configured for `SERIALIZABLE` isolation. That level is appropriate for this small CRUD application because it prioritizes consistent relationship and uniqueness checks over maximizing simultaneous writes. SQLite may serialize or briefly block competing writers; the application does not currently retry lock errors.

## SQL injection protection

All database reads and writes use SQLAlchemy's ORM. SQLAlchemy binds request values as SQL parameters rather than concatenating them into query text, so SQL-looking input is treated as data and cannot change a query's structure. Keep using ORM expressions and mapped model operations; do not build SQL statements from request values.

The API also validates text inputs on the server: values must be strings, surrounding whitespace is trimmed, and fields with schema limits are capped at their declared lengths. This validation improves data quality but is not a substitute for parameter binding; punctuation such as quotes is preserved rather than stripped. Database constraints provide additional defense in depth for unique usernames and review ratings, while the API verifies referenced records before writes.

## API

The Flask API returns JSON for data and validation errors. The collection endpoints return records; the item endpoints update or delete the record identified by its integer ID.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/parks` | List parks, including average rating |
| `POST` | `/api/parks` | Create a park |
| `PUT` | `/api/parks/<park_id>` | Update a park |
| `DELETE` | `/api/parks/<park_id>` | Delete a park if it has no rides |
| `GET` | `/api/rides` | List rides |
| `POST` | `/api/rides` | Create a ride |
| `PUT` | `/api/rides/<ride_id>` | Update a ride |
| `DELETE` | `/api/rides/<ride_id>` | Delete a ride if it has no reviews |
| `GET` | `/api/users` | List users |
| `POST` | `/api/users` | Create a user |
| `PUT` | `/api/users/<user_id>` | Update a user |
| `DELETE` | `/api/users/<user_id>` | Delete a user if they have no reviews |
| `GET` | `/api/reviews` | List reviews |
| `POST` | `/api/reviews` | Create a review |
| `PUT` | `/api/reviews/<review_id>` | Update a review |
| `DELETE` | `/api/reviews/<review_id>` | Delete a review |

Example request to create a park:

```bash
curl -X POST http://127.0.0.1:5000/api/parks \
  -H "Content-Type: application/json" \
  -d '{"name":"Example Park","address":"Example City"}'
```

For relationship constraints, delete records from the dependent table first. For example, delete a ride's reviews before deleting that ride, and delete all of a park's rides before deleting the park.

## Development checks

Run these commands from `frontend/`:

```bash
npm run lint
npm run build
```

The production frontend files are generated in `frontend/dist/`. The current Flask app is configured for local API development; the Vite development proxy is not a production hosting setup.

## Project layout

```text
.
├── app.py                 # Flask API and SQLAlchemy models
├── requirements.txt       # Python dependencies
├── instance/
│   └── coasters.db        # Local SQLite database (created at runtime)
└── frontend/
    ├── package.json       # Frontend dependencies and scripts
    ├── vite.config.js     # Development API proxy
    └── src/
        ├── App.jsx        # React UI, CRUD actions, and filters
        ├── App.css        # Application styles
        └── index.css      # Global styles and theme
```
