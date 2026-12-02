# Connect SMA School Districts

1. Open the Apps Script project that serves the tracker's existing PACER API. Add a script file named `SmaSchoolDistricts` and copy in [SmaSchoolDistricts.gs](./SmaSchoolDistricts.gs).
2. In the existing `action=all` handler, add this field to the response object before it is serialized. Use the same spreadsheet object that supplies the SMA and PFAS tabs.

   ```js
   response.smaSchoolDistricts = getSmaSchoolDistrictRecords_(spreadsheet);
   ```

3. Save and update the existing web app deployment with a new version so the tracker can continue using its configured URL. Open the SMA School Districts view and check its record count against the sheet.

The reader expects headers in row 1 and uses columns A through I on the `SMA (School Districts)` tab. Filing dates use the sheet's displayed date format. If your existing checkbox edit logger uses a sheet or column allowlist, include this tab with plaintiff names in A and tracked checkboxes in D and F through I. The activity feed already displays the sheet name supplied by that logger.
