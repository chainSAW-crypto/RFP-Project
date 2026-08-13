const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/proposal.controller');

router.get('/', ctrl.listProposals);
router.get('/flags', ctrl.listFlags);
router.get('/:id', ctrl.getProposal);
router.delete('/:id', ctrl.deleteProposal);
router.get('/:id/export', ctrl.exportProposal);
// Segment form rather than /export.xlsx — express 4 treats '.' literally in paths.
router.get('/:id/export/xlsx', ctrl.exportProposalXlsx);
router.post('/:id/import', ctrl.importFlowResults);
router.post('/:id/handoff-confirmed', ctrl.confirmHandoff);
router.post('/:id/handoff-reopen', ctrl.reopenHandoff);
// Declared before the /:sectionId routes so 'merge' isn't swallowed as an id.
router.post('/:id/sections/merge', ctrl.mergeSections);
router.post('/:id/sections/bulk-delete', ctrl.bulkDeleteSections);
router.patch('/:id/sections/:sectionId', ctrl.updateSection);
router.delete('/:id/sections/:sectionId', ctrl.deleteSection);
router.post('/:id/submit', ctrl.submitForApproval);
router.post('/:id/finalize', ctrl.finalizeProposal);

module.exports = router;
