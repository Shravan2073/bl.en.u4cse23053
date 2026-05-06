Campus Notifications Microservice - System Design

Stage 1
  I used simple REST APIs for notifications.
  Every protected request needs the bearer token in the Authorization header.

  POST /evaluation-service/notifications
    creates a normal notification.

```json
{
  "studentID": "bl.en.u4cse23053",
  "type": "Event",
  "message": "Campus placement drive on 2026-05-10"
}
```

  GET /evaluation-service/notifications
    returns the saved notifications for the student.

  POST /evaluation-service/notifications/priority
    creates a priority notification.

```json
{
  "studentID": "bl.en.u4cse23053",
  "type": "Placement",
  "message": "CSX Corporation hiring",
  "weight": 10
}
```

  GET /evaluation-service/notifications/priority
    returns the top priority items.

  The field names stay consistent and the only allowed types are Event, Result, and Placement.

Stage 2
  I would use a relational database because the data is structured and needs consistency.
  It also makes joins, filtering, and indexing easier.

  The main tables are:
    students
    notifications
    priority_notifications

```sql
CREATE TABLE students (
  StudentID VARCHAR(255) PRIMARY KEY,
  Email VARCHAR(255) UNIQUE NOT NULL,
  Name VARCHAR(255) NOT NULL,
  CreatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

```sql
CREATE TABLE notifications (
  ID VARCHAR(36) PRIMARY KEY,
  StudentID VARCHAR(255) NOT NULL,
  Type VARCHAR(20) NOT NULL CHECK (Type IN ('Event', 'Result', 'Placement')),
  Message TEXT NOT NULL,
  Timestamp DATETIME NOT NULL,
  isRead BOOLEAN DEFAULT FALSE,
  FOREIGN KEY (StudentID) REFERENCES students(StudentID)
);
```

```sql
CREATE TABLE priority_notifications (
  ID VARCHAR(36) PRIMARY KEY,
  StudentID VARCHAR(255) NOT NULL,
  Type VARCHAR(20) NOT NULL CHECK (Type IN ('Event', 'Result', 'Placement')),
  Message TEXT NOT NULL,
  Weight INT NOT NULL CHECK (Weight BETWEEN 1 AND 10),
  Timestamp DATETIME NOT NULL,
  FOREIGN KEY (StudentID) REFERENCES students(StudentID)
);
```

  As the data grows, the main problems are slow reads, bigger storage, and heavier write cost.
  I would use indexes on StudentID, Timestamp, and Weight, then partition or archive old rows.

Stage 3
  The unread notification query will slow down when the table gets large.

```sql
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC;
```

  I would not index every column.
  That increases write cost and storage without helping much.
  A better index is:

```sql
CREATE INDEX idx_notifications_student_read_created
ON notifications(studentID, isRead, createdAt DESC);
```

  For placement notifications in the last 7 days:

```sql
SELECT DISTINCT studentID
FROM notifications
WHERE notificationType = 'Placement'
  AND createdAt >= NOW() - INTERVAL 7 DAY;
```

```sql
CREATE INDEX idx_notifications_type_created
ON notifications(notificationType, createdAt DESC);
```

Stage 4
  Fetching notifications on every page load will not scale well.
  I would use pagination, lazy loading, and caching.

  Load 20 rows at a time.
  Cache the top priority notifications.
  Archive old records so the active table stays small.

Stage 5
  The main issue with notify all is failure in the middle of the loop.
  Sending email, saving to DB, and pushing in-app updates one by one is not reliable.

  I would use asynchronous processing with retries and a queue.
  If one email fails, the rest should still continue and the failed one can be retried later.

```python
function notify_all(student_ids: array, message: string):
    for student_id in student_ids:
        send_email(student_id, message)
        save_to_db(student_id, message)
        push_to_app(student_id, message)
```

  A better version is to enqueue each task and process it in the background.

Stage 6
  The priority inbox should show the most important unread notifications first.
  Placement should come before Result, and Result before Event.
  Recency should also matter.

```javascript
function calculatePriority(notification) {
  const typeWeight = {
    Placement: 10,
    Result: 5,
    Event: 2
  };

  const hoursSince = (Date.now() - notification.Timestamp) / 3600000;
  const recencyScore = Math.max(0, 10 - hoursSince);

  return typeWeight[notification.Type] + (recencyScore * 0.1);
}
```

  The inbox should be sorted by weight first and timestamp second.
  I would keep only the top 10 visible items and refresh them regularly so new notifications stay on top.
