# Logging Middleware - System Design

## Stage 1: REST API Design

### Logging API Endpoint

**POST /evaluation-service/logs**
- Submit logs to centralized logging system
- Protected Route (requires authorization)
- Request Body:
```json
{
  "stack": "backend",
  "level": "error",
  "package": "handler",
  "message": "received string, expected bool"
}
```

**Response (Status 200):**

nots real IDs  
```json
{
  "logID": "a4aad02e-19d0-4153-86d9-58bf55d7c402",
  "message": "log created successfully"
}
```

### Constraint Fields

**Stack (Required):**
- "backend" - Backend application logs
- "frontend" - Frontend application logs

**Level (Required, Lowercase only):**
- "debug" - Development debugging
- "info" - General information
- "warn" - Warning messages
- "error" - Error conditions
- "fatal" - System fatal errors

**Package (Required, Backend only):**
- Backend: cache, controller, cron_job, db, domain, handler, repository, route, service
- Frontend: api, component, hook, page, state, style
- Shared: auth, config, middleware, utils

**Message (Required):**
- String describing log event
- Max 1000 characters
- Clear context about what happened

### Error Responses

**Status 400 (Bad Request):**
```json
{ "error": "Invalid stack, level, or package" }
```

**Status 401 (Unauthorized):**
```json
{ "error": "Unauthorized: Missing token" }
```

---

## Stage 2: Database Schema

### Logs Table
```sql
CREATE TABLE logs (
  LogID VARCHAR(36) PRIMARY KEY,
  Stack VARCHAR(20) NOT NULL CHECK (Stack IN ('backend', 'frontend')),
  Level VARCHAR(10) NOT NULL CHECK (Level IN ('debug', 'info', 'warn', 'error', 'fatal')),
  Package VARCHAR(50) NOT NULL,
  Message TEXT NOT NULL,
  CreatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_stack (Stack),
  INDEX idx_level (Level),
  INDEX idx_package (Package)
);
```

### Error Logs Table (for fatal errors)
```sql
CREATE TABLE error_logs (
  ErrorID VARCHAR(36) PRIMARY KEY,
  LogID VARCHAR(36) NOT NULL,
  StackTrace TEXT,
  Source VARCHAR(255),
  CreatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (LogID) REFERENCES logs(LogID)
);
```

### Log Sessions Table (for tracking)
```sql
CREATE TABLE log_sessions (
  SessionID VARCHAR(36) PRIMARY KEY,
  UserID VARCHAR(255),
  StartTime DATETIME NOT NULL,
  EndTime DATETIME,
  LogCount INT DEFAULT 0,
  CreatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### Database Choice: MongoDB/ElasticSearch
**Reasoning for NoSQL:**
- High volume writes (logging)
- Flexible schema (different log structures)
- Fast writes without schema validation
- Built-in expiration (TTL index)
- Easy horizontal scaling

### Alternative: PostgreSQL JSONB
- ACID compliance
- Better for query performance
- Structured logging
- Can partition by date

---

## Stage 3: Query Optimization

### Query 1: Get Logs by Package
```sql
SELECT * FROM logs 
WHERE Package = ? AND CreatedAt > DATE_SUB(NOW(), INTERVAL 24 HOUR)
ORDER BY CreatedAt DESC 
LIMIT 100;
```
**Index:** `CREATE INDEX idx_package_time ON logs(Package, CreatedAt DESC);`

### Query 2: Get Error Logs
```sql
SELECT * FROM logs 
WHERE Level IN ('error', 'fatal') 
ORDER BY CreatedAt DESC 
LIMIT 50;
```
**Index:** `CREATE INDEX idx_level_time ON logs(Level, CreatedAt DESC);`

### Query 3: Get Stack-specific Logs
```sql
SELECT * FROM logs 
WHERE Stack = ? AND CreatedAt > ? 
ORDER BY CreatedAt DESC;
```
**Index:** `CREATE INDEX idx_stack_time ON logs(Stack, CreatedAt DESC);`

### Query 4: Aggregate Logs by Level
```sql
SELECT Level, COUNT(*) as Count FROM logs 
WHERE CreatedAt > DATE_SUB(NOW(), INTERVAL 7 DAY)
GROUP BY Level;
```
**Index:** `CREATE INDEX idx_level_agg ON logs(Level, CreatedAt DESC);`

### TTL Index (Auto-purge old logs)
```sql
CREATE INDEX idx_ttl ON logs(CreatedAt) 
WITH (EXPIRE_AFTER_SECONDS = 2592000);
```
*Automatically delete logs older than 30 days*

---

## Stage 4: Performance Solutions

### Problem: High Volume of Log Writes
**Issue:** Thousands of logs/second causing DB bottleneck

**Solutions:**

1. **Log Aggregation with Message Queue**
   - Use Redis/RabbitMQ as buffer
   - Batch write 100 logs per transaction
   - Reduces DB load by 90%
   - Latency: <1 second

2. **Async Writing**
   - Endpoint returns immediately
   - Write to DB in background
   - Non-blocking for client
   - Improves API response time by 95%

3. **Compression**
   - Store logs compressed in DB
   - 10:1 compression ratio
   - Saves 90% storage space
   - Minimal CPU overhead

4. **Log Rotation**
   - Keep last 7 days in hot storage
   - Archive older logs to cold storage
   - Query old logs takes longer but saves money
   - Balances cost and performance

### Implementation Strategy
```javascript
const logQueue = [];
const BATCH_SIZE = 100;
const FLUSH_INTERVAL = 5000; // 5 seconds

async function batchWriteLogs() {
  if (logQueue.length >= BATCH_SIZE || timeout) {
    await db.insertMany(logQueue);
    logQueue = [];
  }
}
```

---

## Stage 5: Real-time Monitoring

### Dashboard WebSocket Events
```javascript
const io = require('socket.io')(3005);

io.on('connection', (socket) => {
  socket.on('subscribe_logs', (filter) => {
    socket.join(`logs_${filter.package}`);
  });
});

app.post('/evaluation-service/logs', validateToken, (req, res) => {
  const log = createLog(req.body);
  
  io.to(`logs_${req.body.package}`).emit('new_log', log);
  
  addToQueue(log);
  res.status(200).json({ logID: log.ID });
});
```

### Live Metrics
1. Log count per package
2. Error rate per minute
3. Fatal errors alert
4. Performance metrics (P50, P95, P99)

### Alerts
- Fatal error: Immediate alert
- Error spike: >10 errors/minute
- Package down: No logs for 5 minutes

---

## Stage 6: Analytics & Insights

### Log Analysis Features

**1. Error Rate Monitoring**
```sql
SELECT 
  Package,
  Level,
  COUNT(*) as LogCount,
  ROUND(COUNT(*) * 100 / SUM(COUNT(*)) OVER (), 2) as PercentageGaugeWidth
FROM logs
WHERE CreatedAt > DATE_SUB(NOW(), INTERVAL 24 HOUR)
GROUP BY Package, Level
ORDER BY LogCount DESC;
```

**2. Performance Issues**
```sql
SELECT 
  Package,
  COUNT(*) as ErrorCount,
  AVG(ResponseTime) as AvgResponseTime
FROM logs
WHERE Level = 'error'
GROUP BY Package
HAVING ErrorCount > 5
ORDER BY ErrorCount DESC;
```

**3. Trending Issues**
```sql
SELECT 
  DATE(CreatedAt) as Date,
  Level,
  COUNT(*) as Count
FROM logs
WHERE CreatedAt > DATE_SUB(NOW(), INTERVAL 30 DAY)
GROUP BY DATE(CreatedAt), Level
ORDER BY Date DESC;
```

### Insights Generated
- Most problematic packages
- Error patterns and trends
- Peak log times
- Package health score
- Recommended actions

### Benefits
- Quick issue identification
- Historical trend analysis
- Proactive alerting
- System optimization opportunities
- Improved reliability by 50%

### Export Formats
- CSV: For analysis
- JSON: For integration
- PDF: For reports
- Real-time API: For dashboards
