// A CCEW certificate that arrived by itself (a Formbay form's documents, a BCNSW eCert email)
// filed on the job's Compliance (CCEW) card: the PDF into project-documents/ccew/<job id>/ and
// projects.ccew_file_path, so "No CCEW uploaded yet" clears and the handover check passes.
// A certificate already on the job is kept, never replaced. Used by _shared/formbay-sync.js and
// _shared/portal-email-intake.js. Writes: storage (project-documents), projects.

// name: the file's name under ccew/<job id>/ (letters, digits, dot, dash). Returns the path when
// this certificate became the job's CCEW, null when the job already had one.
async function fileCcew(db, projectId, name, bytes) {
  const path = `ccew/${projectId}/${String(name).replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const { error: upErr } = await db.storage.from('project-documents').upload(path, bytes, { contentType: 'application/pdf', upsert: true });
  if (upErr) throw upErr;
  const { data, error } = await db.from('projects').update({ ccew_file_path: path, ccew_not_required_reason: null })
    .eq('id', projectId).is('ccew_file_path', null).select('id');
  if (error) throw error;
  return data && data.length ? path : null;
}

module.exports = { fileCcew };
