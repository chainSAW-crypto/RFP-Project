const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/proposal.controller');

router.get('/', ctrl.listProposals);
router.get('/flags', ctrl.listFlags);
router.get('/:id', ctrl.getProposal);
router.get('/:id/export', ctrl.exportProposal);
router.patch('/:id/sections/:sectionId', ctrl.updateSection);
router.post('/:id/submit', ctrl.submitForApproval);
router.post('/:id/finalize', ctrl.finalizeProposal);

module.exports = router;
