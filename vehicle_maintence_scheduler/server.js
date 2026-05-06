const express = require('express');
const bodyParser = require('body-parser');

const app = express();
const PORT = 3001;

const TOKEN_HEADER = 'authorization';

app.use(bodyParser.json());

const validateToken = (req, res, next) => {
  const token = req.headers[TOKEN_HEADER];
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }
  next();
};

const depots = [
  { ID: 1, MechanicHours: 60 },
  { ID: 2, MechanicHours: 135 },
  { ID: 3, MechanicHours: 188 },
  { ID: 4, MechanicHours: 97 },
  { ID: 5, MechanicHours: 164 }
];

const vehicles = [
  { TaskID: '264e638f-1c7a-4d67-9f9c-53f3d1766d37', Duration: 1, Impact: 5 },
  { TaskID: '73ce9dca-1536-4a7a-9f1e-c67083efa061', Duration: 6, Impact: 2 },
  { TaskID: '4b6e22ee-b4ed-45a4-a6af-5294b0d69f37', Duration: 1, Impact: 3 },
  { TaskID: 'd6372f32-852b-46a9-8e8c-e730fecc3c22', Duration: 5, Impact: 5 },
  { TaskID: 'ec40b581-b0fc-43e0-aM7-871fdafe8167', Duration: 7, Impact: 3 },
  { TaskID: '4b1e3165-67c9-4e96-a5c3-2d2008Sd293b', Duration: 6, Impact: 3 },
  { TaskID: '33d065c0-3815-4e10-a18a-993b1173e9a8', Duration: 5, Impact: 1 },
  { TaskID: '72a91abc-4ed7-492c-9e99-348e74379530', Duration: 5, Impact: 9 },
  { TaskID: '8a7ff5b1-335c-4a2f-96d8-094a362e701', Duration: 6, Impact: 10 }
];

app.get('/evaluation-service/depots', validateToken, (req, res) => {
  res.status(200).json({ depots });
});

app.get('/evaluation-service/vehicles', validateToken, (req, res) => {
  res.status(200).json({ vehicles });
});

app.listen(PORT, () => {
  console.log(`Vehicle Maintenance Scheduler running on port ${PORT}`);
});
