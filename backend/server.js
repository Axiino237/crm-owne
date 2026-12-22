require('dotenv').config();
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('❌ FATAL: JWT_SECRET must be set and at least 32 characters long.');
  process.exit(1);
}
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const http = require('http');
const socketIo = require('socket.io');
const { connectDB } = require('./config/db');

const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,https://crm.axiino.com,https://crm-169-58-78-11.sslip.io')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

const corsOriginValidator = (origin, callback) => {
  if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
  return callback(new Error('CORS policy: Origin not allowed'));
};

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: corsOriginValidator,
    credentials: true
  }
});

// Map of active users: userId -> Set(socket.id)
const activeUsers = new Map();
// Map of active calls: socket.id -> targetUserId
const activeCallPairs = new Map();

// Configure socket authentication middleware
io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Authentication error: Token missing'));

  try {
    const jwt = require('jsonwebtoken');
    const { User, Role } = require('./models');
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    
    const user = await User.findByPk(decoded.id, {
      include: [{ model: Role, as: 'role' }]
    });

    if (!user || !user.isActive) {
      return next(new Error('Authentication error: Invalid or inactive user'));
    }

    if (Number(decoded.tokenVersion ?? -1) !== Number(user.tokenVersion ?? 0)) {
      return next(new Error('Authentication error: Token revoked'));
    }

    if (!user.isSuperAdmin && user.organizationId) {
      const { verifyOrgSubscriptionAccess } = require('./utils/subscriptionGuard');
      const access = await verifyOrgSubscriptionAccess(user.organizationId);
      if (!access.allowed) {
        return next(new Error(access.message || 'Organization subscription inactive'));
      }
    }

    socket.user = user;
    next();
  } catch (err) {
    return next(new Error('Authentication error: Token invalid'));
  }
});

// Connection handler
io.on('connection', async (socket) => {
  const userId = socket.user.id;
  
  if (!activeUsers.has(userId)) {
    activeUsers.set(userId, new Set());
    // Broadcast user online status change scoped to same organization only
    if (socket.user.organizationId) {
      io.to(`org_${socket.user.organizationId}`).emit('status_change', { userId, isOnline: true });
    }
  }
  activeUsers.get(userId).add(socket.id);

  // Join personal user room so direct messages reach all sockets for this user
  socket.join(`user_${userId}`);
  socket.join(`user_${String(userId)}`);

  // Join rooms for easy broadcasting (server-verified from DB)
  if (socket.user.organizationId) {
    socket.join(`org_${socket.user.organizationId}`);
  }
  const userCompanyIds = Array.isArray(socket.user.companyIds) && socket.user.companyIds.length > 0
    ? socket.user.companyIds
    : (socket.user.companyId ? [socket.user.companyId] : []);
  userCompanyIds.forEach(cid => {
    if (cid) socket.join(`company_${cid}`);
  });

  try {
    const { Company, ChatServer } = require('./models');
    if (socket.user.organizationId) {
      const isOrgAdmin = socket.user.isSuperAdmin || ['super_admin', 'org_admin'].includes(socket.user.role?.level);
      if (isOrgAdmin) {
        const orgServers = await ChatServer.findAll({
          where: { organizationId: socket.user.organizationId },
          attributes: ['id']
        });
        orgServers.forEach(s => socket.join(`chat_server_${s.id}`));
      } else if (userCompanyIds.length > 0) {
        const comps = await Company.findAll({
          where: { id: userCompanyIds, organizationId: socket.user.organizationId },
          attributes: ['chatServerId']
        });
        comps.forEach(c => {
          if (c.chatServerId) socket.join(`chat_server_${c.chatServerId}`);
        });
      }
    }
  } catch (roomErr) {
    console.warn('Socket chat_server room join warning:', roomErr.message);
  }

  // Helper: verify target user belongs to same organization before WebRTC signaling or Push
  const isSameOrgUser = async (targetUserId) => {
    if (!targetUserId) return false;
    if (socket.user.isSuperAdmin) return true;
    const { User } = require('./models');
    const target = await User.findByPk(targetUserId, { attributes: ['id', 'organizationId', 'isActive'] });
    return Boolean(target && target.isActive && String(target.organizationId) === String(socket.user.organizationId));
  };

  // 🎥 WebRTC Video & Audio Call Signaling
  socket.on('call:initiate', async ({ receiverId, callType = 'video', channelId }) => {
    if (!(await isSameOrgUser(receiverId))) return;
    const caller = socket.user;
    activeCallPairs.set(socket.id, receiverId);

    const callData = {
      callerId: caller.id,
      callerName: caller.name,
      callerAvatar: caller.avatar,
      receiverId,
      callType,
      channelId,
      timestamp: Date.now()
    };

    // Emit cleanly to the recipient's personal user room
    io.to(`user_${receiverId}`).emit('call:incoming', callData);

    // Deliver Web Push notification if receiver is in background / closed
    try {
      const { sendPushToUser } = require('./utils/webPush');
      sendPushToUser(receiverId, {
        title: `🎥 Incoming Video Call from ${caller.name}`,
        body: `Tap to answer the call`,
        url: `/chat?userId=${caller.id}&incomingCall=true`,
        tag: `call-${caller.id}`,
        requireInteraction: true,
        data: {
          type: 'video_call',
          callerId: caller.id,
          callerName: caller.name,
          callType
        }
      }).catch(err => console.warn('[VideoCall WebPush error]:', err.message));
    } catch (e) {}
  });

  // Helper to cleanly remove active call pairings between two users
  const clearActiveCall = (userId1, userId2) => {
    for (const [sid, peerId] of activeCallPairs.entries()) {
      if (String(peerId) === String(userId1) || String(peerId) === String(userId2)) {
        activeCallPairs.delete(sid);
      }
    }
  };

  socket.on('call:accept', async ({ callerId }) => {
    if (!(await isSameOrgUser(callerId))) return;
    activeCallPairs.set(socket.id, callerId);

    io.to(`user_${callerId}`).emit('call:accepted', {
      receiverId: socket.user.id,
      receiverName: socket.user.name
    });
  });

  socket.on('call:reject', async ({ callerId, reason }) => {
    if (!(await isSameOrgUser(callerId))) return;
    activeCallPairs.delete(socket.id);
    clearActiveCall(socket.user.id, callerId);

    io.to(`user_${callerId}`).emit('call:rejected', {
      receiverId: socket.user.id,
      receiverName: socket.user.name,
      reason: reason || 'declined'
    });
  });

  socket.on('call:end', async ({ targetUserId }) => {
    if (!(await isSameOrgUser(targetUserId))) return;
    activeCallPairs.delete(socket.id);
    clearActiveCall(socket.user.id, targetUserId);

    if (targetUserId) {
      io.to(`user_${targetUserId}`).emit('call:ended', {
        fromUserId: socket.user.id
      });
    }
  });

  socket.on('call:signal', async ({ targetUserId, signal }) => {
    if (targetUserId && (await isSameOrgUser(targetUserId))) {
      io.to(`user_${targetUserId}`).emit('call:signal', {
        fromUserId: socket.user.id,
        signal
      });
    }
  });

  socket.on('disconnect', () => {
    // If user disconnects during an ongoing call, inform the other party immediately
    if (activeCallPairs.has(socket.id)) {
      const peerId = activeCallPairs.get(socket.id);
      activeCallPairs.delete(socket.id);
      if (peerId) {
        io.to(`user_${peerId}`).emit('call:ended', { fromUserId: userId });
      }
    }

    const userSockets = activeUsers.get(userId);
    if (userSockets) {
      userSockets.delete(socket.id);
      if (userSockets.size === 0) {
        activeUsers.delete(userId);
        // Broadcast user offline status change scoped to same organization only
        if (socket.user.organizationId) {
          io.to(`org_${socket.user.organizationId}`).emit('status_change', { userId, isOnline: false });
        }
      }
    }
  });
});

// Attach socket objects to express app
app.set('io', io);
app.set('activeUsers', activeUsers);

// ⏰ Start automated 30-minute check-in reminder service (IST Shift Hours)
const { startAttendanceReminderService } = require('./utils/attendanceReminder');
startAttendanceReminderService(io, activeUsers);

// Security & Middleware
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: corsOriginValidator,
  credentials: true
}));
app.use(express.json({
  limit: '5mb',
  verify: (req, _res, buf) => {
    req.rawBody = buf.toString('utf8');
  }
}));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Strip raw 500 error details in production mode
if (process.env.NODE_ENV === 'production') {
  app.use((req, res, next) => {
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 500 && body && typeof body === 'object' && 'error' in body) {
        const { error: _omitted, ...safeBody } = body;
        return originalJson(safeBody);
      }
      return originalJson(body);
    };
    next();
  });
}

// Optional Redis rate-limit store & Socket.IO adapter for horizontal scaling
let rateLimitStore;
if (process.env.REDIS_URL) {
  try {
    const { createClient } = require('redis');
    const { createAdapter } = require('@socket.io/redis-adapter');
    const { RedisStore } = require('rate-limit-redis');
    const pubClient = createClient({ url: process.env.REDIS_URL });
    const subClient = pubClient.duplicate();
    Promise.all([pubClient.connect(), subClient.connect()])
      .then(() => {
        io.adapter(createAdapter(pubClient, subClient));
        console.log('✅ Socket.IO Redis adapter connected for multi-instance scaling');
      })
      .catch(err => console.warn('⚠️ Socket.IO Redis adapter failed:', err.message));
    rateLimitStore = new RedisStore({
      sendCommand: (...args) => pubClient.sendCommand(args)
    });
  } catch (err) {
    console.warn('⚠️ Redis scaling packages not installed; falling back to in-memory store:', err.message);
  }
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  ...(rateLimitStore ? { store: rateLimitStore } : {}),
  message: { success: false, message: 'Too many requests, please try again later.' }
});
app.use('/api/auth', authLimiter);
app.use('/api/public', authLimiter);
app.use('/api/esign/public', authLimiter);

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/uam', require('./routes/uam'));
app.use('/api/roles', require('./routes/roles'));
app.use('/api/permissions', require('./routes/permissions'));
app.use('/api/organizations', require('./routes/organizations'));
app.use('/api/companies', require('./routes/companies'));
app.use('/api/departments', require('./routes/departments'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/org-overview', require('./routes/orgOverview'));
app.use('/api/leads', require('./routes/leads'));
app.use('/api/expos', require('./routes/expos'));
app.use('/api/performance', require('./routes/performance'));
app.use('/api/closed-sales', require('./routes/closedSales'));
app.use('/api/designs', require('./routes/designs'));
app.use('/api/work-orders', require('./routes/designs'));
app.use('/api/inventory', require('./routes/inventory'));
app.use('/api/quotations', require('./routes/quotations'));
app.use('/api/audit-logs', require('./routes/auditLogs'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/chat', require('./routes/chat'));
app.use('/api/staff-summary', require('./routes/staffSummary'));
app.use('/api/payslips', require('./routes/payslips'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/public', require('./routes/publicSaas'));
app.use('/api/saas-admin', require('./routes/saasAdmin'));
app.use('/api/esign', require('./routes/esign'));
app.use('/uploads/avatars', (req, res, next) => {
  res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; img-src 'self' data:;");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
}, express.static(require('path').join(__dirname, 'uploads', 'avatars')));

app.use('/uploads', (req, res) => {
  return res.status(403).json({
    success: false,
    message: 'Direct unauthenticated access to /uploads is disabled. Use authenticated API file endpoints.'
  });
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'CRM API is running', timestamp: new Date() });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ success: false, message: 'File is too large. Maximum allowed size is 2GB.' });
  }
  const isProd = process.env.NODE_ENV === 'production';
  res.status(500).json({ success: false, message: isProd ? 'Internal Server Error' : (err.message || 'Internal Server Error') });
});

const PORT = process.env.PORT || 5000;

// Start server only after DB is fully connected + synced
const startServer = async () => {
  // Wait for DB connection + ALTER TYPE + sync to complete
  await connectDB();

  server.listen(PORT, async () => {
    console.log(`\n🚀 CRM Server running on http://localhost:${PORT}`);
    console.log(`📋 API Docs: http://localhost:${PORT}/api/health\n`);

    // Auto-seed/ensure permissions for admin-level roles on startup
    try {
      const { Role, Permission } = require('./models');
      const { Op } = require('sequelize');

      // Automatically correct custom roles that need correct level mapping
      await Role.update({ level: 'org_admin' }, { where: { name: 'ORG ADMIN' } });

      // Seed for elevated admin roles only (never auto-grant full financial/payroll access to dept_manager on boot)
      const adminRoles = await Role.findAll({
        where: {
          [Op.or]: [
            { code: ['SUPER_ADMIN', 'ADMIN'] },
            { level: 'org_admin' }
          ]
        }
      });

      for (const role of adminRoles) {
        const fullAccess = { canView: true, canCreate: true, canEdit: true, canDelete: true };
        const ensurePerm = async (module, screen, access = fullAccess) => {
          await Permission.findOrCreate({
            where: { roleId: role.id, module, screen },
            defaults: { roleId: role.id, module, screen, ...access }
          });
        };

        // ✅ Dashboard — ALL business stat widgets & scopes
        await ensurePerm('dashboard', 'dashboard-home');
        await ensurePerm('dashboard', 'dashboard-all');
        await ensurePerm('dashboard', 'dashboard-date-filter');
        await ensurePerm('dashboard', 'dashboard-user-filter');
        await ensurePerm('dashboard', 'leads-widget');
        await ensurePerm('dashboard', 'calls-widget');
        await ensurePerm('dashboard', 'interested-leads-widget');
        await ensurePerm('dashboard', 'projects-widget');
        await ensurePerm('dashboard', 'pending-projects-widget');
        await ensurePerm('dashboard', 'completed-projects-widget');
        await ensurePerm('dashboard', 'quote-sent-count-card');
        await ensurePerm('dashboard', 'quote-sent-count-card-team');
        await ensurePerm('dashboard', 'quote-sent-value-card');
        await ensurePerm('dashboard', 'quote-sent-value-card-team');
        await ensurePerm('dashboard', 'total-profit-card');
        await ensurePerm('dashboard', 'monthly-profit-card');
        await ensurePerm('dashboard', 'deductions-card');
        await ensurePerm('dashboard', 'profit-trend-chart');
        await ensurePerm('dashboard', 'recent-leads-list');
        await ensurePerm('dashboard', 'recent-projects-list');

        // ✅ Dashboard — Top performers & system overview
        await ensurePerm('dashboard', 'top-performers-widget');
        if (role.code === 'SUPER_ADMIN') {
          await ensurePerm('dashboard', 'total-designs-widget');
          await ensurePerm('dashboard', 'pending-designs-widget');
          await ensurePerm('dashboard', 'completed-designs-widget');
          await ensurePerm('dashboard', 'change-designs-widget');
          await ensurePerm('dashboard', 'upcoming-expos-widget');
        }
        await ensurePerm('dashboard', 'system-overview');

        // ✅ Core modules
        await ensurePerm('performance', 'performance-view');
        await ensurePerm('closed_sales', 'closed-sales-list');
        await ensurePerm('closed_sales', 'closed-sales-all');
        await ensurePerm('closed_sales', 'closed-sales-filters');
        await ensurePerm('closed_sales', 'closed-sales-name-filter');
        await ensurePerm('closed_sales', 'closed-sales-sort');
        await ensurePerm('closed_sales', 'closed-sales-value');
        await ensurePerm('closed_sales', 'closed-sales-paid');
        await ensurePerm('closed_sales', 'closed-sales-balance');
        await ensurePerm('closed_sales', 'closed-sales-vendor-payout');
        await ensurePerm('closed_sales', 'closed-sales-tax-calc');
        await ensurePerm('attendance', 'attendance-list');
        await ensurePerm('attendance', 'attendance-my-corrections');
        await ensurePerm('attendance', 'attendance-correction-approvals');
        await ensurePerm('attendance', 'attendance-payroll');
        await ensurePerm('attendance', 'attendance-team');
        await ensurePerm('attendance', 'attendance-all-departments');
        await ensurePerm('attendance', 'attendance-holidays');

        // ✅ Chat module
        await ensurePerm('chat', 'chat-room');
        await ensurePerm('chat', 'chat-workspaces');

        // ✅ Design module
        await ensurePerm('design', 'design-list');
        await ensurePerm('design', 'my-projects-list');
        await ensurePerm('design', 'completed-models-list');

        // ✅ Leads & Quotations
        await ensurePerm('leads', 'leads-list');
        await ensurePerm('leads', 'leads-all');
        await ensurePerm('leads', 'lead-create');
        await ensurePerm('leads', 'lead-edit');
        await ensurePerm('leads', 'lead-delete');
        await ensurePerm('quotations', 'quotations-list');
        await ensurePerm('quotations', 'quotation-create');
        await ensurePerm('quotations', 'quotation-export');

        // ✅ SaaS Billing & Tenants
        await ensurePerm('saas', 'saas-billing');

        // ✅ Audit logs & Platform SaaS Tenants - SUPER_ADMIN only
        if (role.code === 'SUPER_ADMIN') {
          await ensurePerm('uam', 'audit-logs-list');
          await ensurePerm('saas', 'saas-tenants');
        }
      }
      console.log(`✅ Permissions auto-synced for ${adminRoles.length} admin-level role(s)`);

      // Seed default SaaS Plans idempotently
      const { Plan } = require('./models');
      const { DEFAULT_PLAN_MODULES } = require('./utils/planEntitlements');
      const defaultPlans = [
        {
          code: 'starter',
          name: 'Starter',
          tagline: 'For growing sales teams',
          monthlyPrice: 1999,
          yearlyPrice: 1599,
          maxCompanies: 1,
          maxUsers: 15,
          maxLeads: 5000,
          allowedModules: DEFAULT_PLAN_MODULES.starter,
          features: ['1 Company Workspace', 'Up to 15 Active Users', 'Leads, Follow-ups & Quotations', 'Attendance & Leave Portal']
        },
        {
          code: 'growth',
          name: 'Growth',
          tagline: 'Best for multi-company businesses',
          monthlyPrice: 4999,
          yearlyPrice: 3999,
          maxCompanies: 2,
          maxUsers: 50,
          maxLeads: 25000,
          allowedModules: DEFAULT_PLAN_MODULES.growth,
          features: ['Up to 2 Companies in 1 Org', 'Up to 50 Active Users', 'Full Granular UAM', 'Automated Payroll & PDF Payslips', 'Operations & Team Chat']
        },
        {
          code: 'enterprise',
          name: 'Enterprise',
          tagline: 'Custom scale & white-label SaaS',
          monthlyPrice: 12999,
          yearlyPrice: 9999,
          maxCompanies: -1,
          maxUsers: -1,
          maxLeads: -1,
          allowedModules: DEFAULT_PLAN_MODULES.enterprise,
          features: ['Unlimited Companies & Users', 'White-Label Domain & Branding', 'Dedicated Backups & Priority SLA']
        }
      ];
      for (const p of defaultPlans) {
        await Plan.findOrCreate({ where: { code: p.code }, defaults: p });
      }
    } catch (err) {
      console.log('⚠️ Could not auto-sync permissions:', err.message);
    }
  });
};

startServer();
