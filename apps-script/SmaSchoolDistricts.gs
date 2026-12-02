function getSmaSchoolDistrictRecords_(spreadsheet) {
  const sheet = spreadsheet.getSheetByName("SMA (School Districts)");
  if (!sheet) return null;

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const range = sheet.getRange(2, 1, lastRow - 1, 9);
  const values = range.getValues();
  const records = [];

  range.getDisplayValues().forEach((row, index) => {
    const [plaintiff, filer, caseNumber, , dateFiled] = row;
    if (!plaintiff.trim() && !caseNumber.trim()) return;

    const [, , , filed, , caseAssigned, proposedSummons, summonsIssued, emailSummons] = values[index];
    records.push({
      rowNumber: index + 2,
      plaintiff,
      filer,
      caseNumber,
      dateFiled,
      filed: filed === true,
      caseAssigned: caseAssigned === true,
      proposedSummons: proposedSummons === true,
      summonsIssued: summonsIssued === true,
      emailSummonsToDefendantGroup: emailSummons === true
    });
  });

  return records;
}
