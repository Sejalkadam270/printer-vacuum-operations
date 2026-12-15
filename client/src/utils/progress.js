// What an agent still has to do on a report. Mirrors missingSteps() on the server:
// a report is finished when it is handled (Attended / Sent to Warehouse), has a saved
// issue report and an uploaded video.
export function missingSteps(r) {
  const missing = [];
  if (!['Attended', 'Sent to Warehouse'].includes(r.HandlingStatus)) missing.push('Status');
  const issueDone = r.IssueFound === 'No'
    || (r.IssueFound === 'Yes' && Boolean((r.IssueCategory || '').trim()) && (r.IssueDescription || '').trim().length >= 5);
  if (!issueDone) missing.push('Issue report');
  if (!r.VideoURL) missing.push('Video');
  return missing;
}
