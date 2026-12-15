import { clientMessage } from '../i18n/clientMessages.js';
import axiosClient from './axiosClient.js';

// Work evidence for ONSITE orders (order-service, /orders/{orderId}/evidence).
// Only the order's provider may upload, and only while the order is IN_PROGRESS
// and its onsite execution is IN_SERVICE; both sides of the order may read.
export const EVIDENCE_PHASES = [
  { value: 'BEFORE', label: "c09c2bd887f", short: "c6339f24d13", tone: 'info' },
  { value: 'DURING', label: "cae875642aa", short: "cae875642aa", tone: 'progress' },
  { value: 'AFTER', label: "c802bddea9b", short: 'evidenceAfterShort', tone: 'success' },
  { value: 'ISSUE', label: "c36824380c1", short: "c36824380c1", tone: 'warning' },
];

export const phaseOf = (value) => EVIDENCE_PHASES.find((p) => p.value === value) ?? EVIDENCE_PHASES[0];

// order-service error codes → messages a provider can act on.
const ERROR_MESSAGES = {
  get 1008(){ return clientMessage('c66021a18cd'); },
  get 2004(){ return clientMessage('c74d9cf275c'); },
  get 2021(){ return clientMessage('c2a51de4e12'); },
  get 2022(){ return clientMessage('c751e7d5df1'); },
  get 2023(){ return clientMessage('c8f5a0a779f'); },
};

export const evidenceErrorMessage = (err) =>
  ERROR_MESSAGES[err?.code] || err?.message || clientMessage('cc0ba993357');

export const evidenceApi = {
  // WorkEvidenceResponse { workEvidenceId, executionId, phase, uploadedBy, storedFileId, fileUrl,
  //   latitude, longitude, capturedAt, createdAt }, paged and newest first.
  getEvidence: (orderId, { phase, page = 0, size = 50 } = {}) =>
    axiosClient.get(`/order/orders/${orderId}/evidence`, {
      params: phase ? { phase, page, size } : { page, size },
    }),

  // body: { phase, fileId, latitude?, longitude?, capturedAt? }
  createEvidence: (orderId, body) => axiosClient.post(`/order/orders/${orderId}/evidence`, body),
};

export default evidenceApi;
