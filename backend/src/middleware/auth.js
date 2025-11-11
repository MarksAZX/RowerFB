const jwt = require('jsonwebtoken');
const { db } = require('../database/sqlite');
const { logger } = require('../utils/logger');

const authMiddleware = async (req, res, next) => {
  try {
    // Get token from header or cookie
    let token = req.header('Authorization');

    if (token && token.startsWith('Bearer ')) {
      token = token.substring(7);
    } else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    // Allow anonymous access for certain endpoints
    const publicEndpoints = [
      '/api/auth/register',
      '/api/auth/login',
      '/api/upload', // Allow anonymous uploads
      '/health'
    ];

    const isPublicEndpoint = publicEndpoints.some(endpoint =>
      req.path.startsWith(endpoint)
    );

    if (!token && !isPublicEndpoint) {
      return res.status(401).json({
        success: false,
        error: 'Access denied. No token provided.'
      });
    }

    if (token) {
      try {
        // Verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Get user from database
        const user = await db.getUserById(decoded.id);
        if (!user) {
          return res.status(401).json({
            success: false,
            error: 'Invalid token. User not found.'
          });
        }

        // Attach user to request
        req.user = {
          id: user.id,
          email: user.email,
          created_at: user.created_at
        };

        logger.info(`Authenticated user: ${user.email}`, {
          userId: user.id,
          path: req.path,
          method: req.method
        });

      } catch (jwtError) {
        if (jwtError.name === 'TokenExpiredError') {
          return res.status(401).json({
            success: false,
            error: 'Token expired. Please login again.'
          });
        } else if (jwtError.name === 'JsonWebTokenError') {
          return res.status(401).json({
            success: false,
            error: 'Invalid token.'
          });
        } else {
          logger.error('JWT verification error:', jwtError);
          return res.status(401).json({
            success: false,
            error: 'Token verification failed.'
          });
        }
      }
    }

    next();
  } catch (error) {
    logger.error('Auth middleware error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error in authentication.'
    });
  }
};

// Optional auth middleware - allows both authenticated and anonymous access
const optionalAuth = async (req, res, next) => {
  try {
    let token = req.header('Authorization');

    if (token && token.startsWith('Bearer ')) {
      token = token.substring(7);
    } else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await db.getUserById(decoded.id);

        if (user) {
          req.user = {
            id: user.id,
            email: user.email,
            created_at: user.created_at
          };
        }
      } catch (jwtError) {
        // Ignore JWT errors in optional auth - just continue without user
        logger.debug('Optional auth JWT error:', jwtError.message);
      }
    }

    next();
  } catch (error) {
    logger.error('Optional auth middleware error:', error);
    next(); // Continue without user in case of errors
  }
};

module.exports = { authMiddleware, optionalAuth };