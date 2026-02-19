Create a minimal but clean Proof of Concept web application focused on CSV import, display, and local persistence using IndexedDB.

Goal (Phase 1 POC)

Build a small frontend app that:

Allows the user to upload a CSV file

Parses the CSV

Displays the parsed data in a table

Stores the parsed data in IndexedDB

Reloads data from IndexedDB on page refresh

No backend

No analytics yet

This is still a CSV import + display POC, but with local persistence.

Tech Stack

React (Vite)

TypeScript

PapaParse

Dexie (IndexedDB wrapper)

Basic CSS (no UI framework)

Functional components only

Dependencies

Install:

papaparse

dexie

Ensure project runs with:

npm install
npm run dev

Features
1️⃣ CSV Upload

File input accepting .csv

Parse using PapaParse

Assume header row exists

Convert to array of strongly typed objects

Handle errors

Show loading state

2️⃣ IndexedDB Persistence

Use Dexie.

Create a database:

Name: FabAnalyticsDB

Table:

datasets

id (auto increment)

name (string)

createdAt (Date)

rows

id (auto increment)

datasetId (number)

data (object)

When CSV is imported:

Create new dataset entry

Store all rows in IndexedDB

Link rows via datasetId

On app load:

Check if a dataset exists

If yes, load most recent dataset

Display it automatically

3️⃣ Data Display

Create dynamic table:

Headers from CSV keys

Rows from stored data

Scrollable container

Display:

Number of rows

Number of columns

Dataset creation date

Must handle at least 5k rows without crashing.

File Structure

Create clean architecture:

src/
  main.tsx
  App.tsx
  db/
    db.ts
  components/
    CSVUploader.tsx
    DataTable.tsx
  types/
    csv.ts
  styles/
    global.css


Separation of concerns:

db.ts → Dexie setup

CSVUploader → parsing + saving

DataTable → rendering

App → orchestration

UX

Centered layout

Title: "Fab CSV Analytics - POC"

Show:

Dataset name

Import date

Row count

If no dataset → show message

Add a "Clear Data" button (wipe IndexedDB)

Code Quality

Strict TypeScript (no any)

Proper types for CSV rows (generic Record<string, string> if needed)

Async/await for DB

Error boundaries where relevant

Clean readable code

No unnecessary dependencies

No backend calls

Important Constraints

Generate ALL necessary files

Include package.json

Ensure no TypeScript errors

Ensure IndexedDB logic works

Ensure data persists after page refresh

Do NOT implement analytics yet

Listing title	Net units	Licence	Price	Gross revenue	Revenue share	Earned revenue	Adjustment	Earned revenue YTD
LEVEL DESIGN ASSISTANT DEMO	2247		$0.00	$0.00	88%	$0.00	-	$0.00
Flow generator	26		$6.00	$156.00	88%	$137.28	-	$137.28
Compiler Booster	9		$5.99	$53.91	88%	$47.44	-	$168.68
Dissolve Teleport Effect	5		$12.99	$64.95	88%	$57.16	-	$91.45
Flow generator	5		$19.99	$99.95	88%	$87.96	-	$175.91
Bug Reporter	2		$29.99	$59.98	88%	$52.78	-	$52.78
Dissolve Teleport Effect	0		$6.50	$0.00	88%	$0.00	-	$5.72
Flow generator	0		$10.00	$0.00	88%	$0.00	-	$35.20
VR Telekinesis along path	0		$9.99	$0.00	88%	$0.00	-	$8.79


Period: 1/3/2023 - 31/3/2023
Namespace Product Title License
Net Unit
Sold
Base Price
(USD)
Gross Epic
Marketplace
Revenue
(USD)
Revenue
Share
%
Revenue
Earned This
Period
(USD)
Adjustment
(USD)
Revenue Earned
Year To Date
(USD)
UE Marketplace Bug Reporter - 2 29.99 59.98 88% 52.78 - 52.78
UE Marketplace Compiler Booster - 9 5.99 53.91 88% 47.44 - 168.68
UE Marketplace Dissolve Teleport
Effect - 5 12.99 64.95 88% 57.16 - 91.45
UE Marketplace Dissolve Teleport
Effect - - 6.50 - 88% - - 5.72
UE Marketplace Flow generator - - 10.00 - 88% - - 35.20
UE Marketplace Flow generator - 5 19.99 99.95 88% 87.96 - 175.91
UE Marketplace Flow generator - 26 6.00 156.00 88% 137.28 - 137.28
UE Marketplace LEVEL DESIGN
ASSISTANT - 2247 - - 88% - - -
UE Marketplace VR Telekinesis
along path - - 9.99 - 88% - - 8.79