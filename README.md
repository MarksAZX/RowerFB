# SQL Editor Full-Stack Application

A comprehensive full-stack SQL editor application that allows users to upload, parse, visualize, edit, and export SQL database files with real-time collaboration features.

## Features

### Core Functionality
- **SQL File Upload**: Upload .sql files with parsing and validation
- **Visual Table Editor**: Spreadsheet-style editing with inline validation
- **Real-time Collaboration**: Multiple users can edit simultaneously via WebSockets
- **Version Control**: Git-like version history with diff visualization
- **Export Options**: Export to different SQL dialects (MySQL, PostgreSQL, SQLite)
- **Database Integration**: Connect to external databases (MySQL, PostgreSQL)
- **Authentication**: User accounts with JWT authentication
- **Responsive Design**: Mobile-friendly interface

### Advanced Features
- **Live SQL Preview**: Monaco editor with syntax highlighting
- **Schema Management**: Add/remove/modify columns and constraints
- **Data Operations**: CRUD operations with pagination and search
- **Auto-save**: Automatic version checkpoints
- **Import/Export**: Multiple format support
- **Collaboration Tools**: User presence, cursor sharing, activity indicators

## Architecture

### Backend (Node.js + Express)
- **Framework**: Express.js with TypeScript
- **Database**: SQLite for sessions/auth + external DB connectors
- **Authentication**: JWT with bcrypt password hashing
- **Real-time**: Socket.IO for WebSocket connections
- **File Handling**: Multer for secure file uploads
- **SQL Parsing**: node-sql-parser for AST manipulation

### Frontend (Next.js 15 + React 19)
- **Framework**: Next.js with TypeScript
- **State Management**: Zustand for global state
- **UI Components**: Tailwind CSS + Headless UI
- **Code Editor**: Monaco Editor with SQL syntax highlighting
- **Real-time**: Socket.IO client for collaboration
- **Forms**: React Hook Form with validation

### Database Layer
- **Primary**: SQLite for application data
- **External**: MySQL and PostgreSQL connectors
- **Schema**: Users, Sessions, Versions, Collaborations tables

## Quick Start

### Prerequisites
- Node.js 18+
- npm or yarn
- Docker (optional)

### Development Setup

1. **Clone the repository**
```bash
git clone <repository-url>
cd RowerFB
```

2. **Install dependencies**

Backend:
```bash
cd backend
npm install
```

Frontend:
```bash
cd ../frontend
npm install
```

3. **Set up environment variables**

Backend (.env):
```bash
cp backend/.env.example backend/.env
# Edit backend/.env with your configuration
```

Frontend (.env.local):
```bash
# frontend/.env.local will be created automatically
# Or create it manually:
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_WS_URL=http://localhost:3001
```

4. **Start the development servers**

Option A: Manual start
```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
cd ../frontend
npm run dev
```

Option B: Docker development
```bash
docker-compose -f docker/docker-compose.dev.yml up
```

5. **Access the application**
- Frontend: http://localhost:3000
- Backend API: http://localhost:3001
- Health check: http://localhost:3001/health

### Production Deployment

Option A: Docker Compose
```bash
docker-compose -f docker/docker-compose.yml up -d
```

Option B: Manual deployment
```bash
# Backend
cd backend
npm run build
npm start

# Frontend
cd ../frontend
npm run build
npm start
```

## API Documentation

### Authentication Endpoints
- `POST /api/auth/register` - Create user account
- `POST /api/auth/login` - Authenticate user
- `POST /api/auth/logout` - Logout user
- `GET /api/auth/profile` - Get user profile

### Session Management
- `POST /api/upload` - Upload SQL file
- `GET /api/sessions/:id` - Get session data
- `DELETE /api/sessions/:id` - Delete session

### Table Operations
- `GET /api/tables` - List all tables
- `GET /api/tables/:name` - Get table data
- `PUT /api/tables/:name` - Update table
- `POST /api/tables` - Create new table
- `DELETE /api/tables/:name` - Delete table

### Version Control
- `GET /api/versions` - List versions
- `POST /api/versions` - Create version
- `GET /api/versions/:id` - Get version content
- `GET /api/versions/:id/diff/:compareId` - Compare versions

### Export Operations
- `POST /api/export` - Export SQL file
- `POST /api/export/preview` - Preview export

### Database Integration
- `POST /api/database/connect` - Connect to external DB
- `GET /api/database/tables` - List external tables
- `POST /api/database/query` - Execute custom query

## WebSocket Events

### Connection Management
- `join-session` - Join editing session
- `leave-session` - Leave session
- `user-joined` - User joined notification
- `user-left` - User left notification

### Real-time Updates
- `table-change` - Table structure/data changed
- `cell-change` - Cell value updated
- `cursor-position` - Cursor position shared
- `user-typing` - Typing indicator

## Database Schema

### SQLite Tables
```sql
-- Users table
CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Sessions table
CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    token TEXT UNIQUE NOT NULL,
    sql_content TEXT NOT NULL,
    original_filename TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Versions table
CREATE TABLE versions (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    version_number INTEGER NOT NULL,
    sql_content TEXT NOT NULL,
    changes_summary TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (session_id) REFERENCES sessions(id)
);

-- Collaborations table
CREATE TABLE collaborations (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    user_id TEXT,
    socket_id TEXT,
    joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_activity DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (session_id) REFERENCES sessions(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
);
```

## Supported SQL Features

### Data Types
- Numeric: INT, BIGINT, DECIMAL, FLOAT, DOUBLE
- String: VARCHAR, TEXT, CHAR
- Date/Time: DATE, DATETIME, TIMESTAMP, TIME
- Boolean: BOOLEAN, BOOL
- Special: JSON, ENUM, SET

### Statements
- CREATE TABLE with column definitions
- INSERT statements with data
- Column constraints (PRIMARY KEY, UNIQUE, NOT NULL)
- Foreign key relationships
- Index definitions

### SQL Dialects
- MySQL (default)
- PostgreSQL
- SQLite

## Testing

### Backend Tests
```bash
cd backend
npm test
npm run test:watch
```

### Frontend Tests
```bash
cd frontend
npm test
npm run test:watch
```

### Manual Testing Checklist
- [ ] Upload valid .sql file
- [ ] Parse complex SQL with multiple tables
- [ ] Edit table structure and data
- [ ] Create version checkpoints
- [ ] Compare different versions
- [ ] Export to different SQL dialects
- [ ] Real-time collaboration between users
- [ ] User authentication flow
- [ ] External database connections

## Configuration

### Environment Variables

#### Backend
```bash
PORT=3001
NODE_ENV=production
JWT_SECRET=your-secret-key
DB_PATH=./data/app.db
CORS_ORIGIN=http://localhost:3000
MAX_FILE_SIZE=10485760
RATE_LIMIT_WINDOW=900000
RATE_LIMIT_MAX=100
```

#### Frontend
```bash
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_WS_URL=http://localhost:3001
NEXT_PUBLIC_MAX_UPLOAD_SIZE=10485760
```

## Security Features

- JWT-based authentication with 24-hour expiration
- Password hashing with bcrypt (12 salt rounds)
- File upload validation (.sql only, max 10MB)
- SQL injection prevention with parameterized queries
- XSS protection with content security headers
- Rate limiting (100 requests per 15 minutes)
- HTTPS enforcement in production
- Secure cookie settings

## Performance Optimizations

### Frontend
- Code splitting with Next.js dynamic imports
- Virtual scrolling for large tables
- Debounced API calls during editing
- Client-side caching and optimistic updates
- Image optimization and lazy loading

### Backend
- Database connection pooling
- SQL query optimization with indexes
- Response compression with gzip
- Static file caching
- Session data caching in Redis (optional)

## Troubleshooting

### Common Issues

1. **Backend won't start**
   - Check if port 3001 is available
   - Verify environment variables
   - Check logs for database connection errors

2. **Frontend build fails**
   - Ensure Node.js 18+ is installed
   - Clear node_modules and reinstall
   - Check TypeScript compilation errors

3. **File upload fails**
   - Verify file is .sql format
   - Check file size (max 10MB)
   - Ensure backend uploads directory exists

4. **WebSocket connection issues**
   - Check CORS configuration
   - Verify WebSocket port accessibility
   - Check network firewall settings

### Logs
- Backend logs: `backend/logs/`
- Application logs: Docker container logs
- Browser console: Frontend debugging

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Guidelines
- Follow existing code style and patterns
- Add TypeScript types for new features
- Include tests for new functionality
- Update documentation for API changes
- Use conventional commit messages

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions:
- Create an issue on GitHub
- Check the documentation
- Review existing issues and discussions

---

**Built with ❤️ using Next.js, Express, TypeScript, and modern web technologies.**