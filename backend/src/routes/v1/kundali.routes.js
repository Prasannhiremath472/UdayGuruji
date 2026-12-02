const express = require('express');
const kundaliController = require('../../controllers/kundaliController');
const { createKundaliValidator, idParamValidator, searchValidator } = require('../../validators/kundaliValidator');
const validate = require('../../middleware/validate');
const { requireAuth, requireRole } = require('../../middleware/authMiddleware');
const optionalAuth = require('../../middleware/optionalAuth');
const { requireCustomerAuth, optionalCustomerAuth } = require('../../middleware/customerAuthMiddleware');
const { kundaliGenerationLimiter } = require('../../middleware/rateLimiter');
const { personValidator } = require('../../validators/matchingValidator');

const router = express.Router();

router.post('/', kundaliGenerationLimiter, optionalAuth, optionalCustomerAuth, createKundaliValidator, validate, kundaliController.create);
router.get('/mine', requireCustomerAuth, kundaliController.getMine);
router.get('/stats/public', kundaliController.getPublicStats);
router.get('/', requireAuth, requireRole('admin', 'staff'), searchValidator, validate, kundaliController.search);
router.get('/:id', optionalAuth, idParamValidator, validate, kundaliController.getById);
router.get('/:id/pdf', optionalAuth, idParamValidator, validate, kundaliController.downloadPdf);
router.get('/:id/book', optionalAuth, idParamValidator, validate, kundaliController.getBook);
router.post('/:id/book/gun-milan', kundaliGenerationLimiter, optionalAuth, idParamValidator, personValidator('partner'), validate, kundaliController.compareBookPartner);
router.get('/:id/transits', kundaliGenerationLimiter, optionalAuth, idParamValidator, validate, kundaliController.getTransits);
router.delete('/:id', requireAuth, requireRole('admin'), idParamValidator, validate, kundaliController.remove);

module.exports = router;
