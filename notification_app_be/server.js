const express = require('express');
const bodyParser = require('body-parser');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 3000;

const TOKEN_HEADER = 'authorization';

app.use(bodyParser.json());

const validateToken = (req, res, next) => {
  const token = req.headers[TOKEN_HEADER];
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }
  next();
};

const notifications = new Map();
const priorityInbox = [];

app.post('/evaluation-service/notifications', validateToken, (req, res) => {
  const { studentID, type, message } = req.body;

  if (!studentID || !type || !message) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const validTypes = ['Event', 'Result', 'Placement'];
  if (!validTypes.includes(type)) {
    return res.status(400).json({ error: 'Invalid notification type' });
  }

  const notificationID = uuidv4();
  const timestamp = new Date().toISOString();

  notifications.set(notificationID, {
    ID: notificationID,
    Type: type,
    Message: message,
    Timestamp: timestamp
  });

  res.status(200).json({
    ID: notificationID,
    Type: type,
    Message: message,
    Timestamp: timestamp
  });
});

app.get('/evaluation-service/notifications', validateToken, (req, res) => {
  const notificationsArray = Array.from(notifications.values());
  res.status(200).json({ notifications: notificationsArray });
});

app.post('/evaluation-service/notifications/priority', validateToken, (req, res) => {
  const { studentID, type, message, weight } = req.body;

  if (!studentID || !type || !message || weight === undefined) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const notificationID = uuidv4();
  const timestamp = new Date().toISOString();

  const priority = {
    ID: notificationID,
    StudentID: studentID,
    Type: type,
    Message: message,
    Weight: weight,
    Timestamp: timestamp
  };

  priorityInbox.push(priority);
  priorityInbox.sort((a, b) => b.Weight - a.Weight);

  res.status(200).json(priority);
});

app.get('/evaluation-service/notifications/priority', validateToken, (req, res) => {
  res.status(200).json({ notifications: priorityInbox.slice(0, 10) });
});

app.listen(PORT, () => {
  console.log(`Campus Notifications running on port ${PORT}`);
});
