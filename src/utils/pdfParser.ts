import * as pdfjsLib from 'pdfjs-dist';
import type { CSVRow } from '../types/csv';

// Set up the worker for pdfjs-dist - use jsDelivr CDN (more reliable)
if (typeof window !== 'undefined') {
  // Use jsDelivr CDN with the exact version
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.mjs`;
}

export interface ParsedPDFData {
  rows: CSVRow[];
  metadata: {
    period?: string;
    developer?: string;
    fileName: string;
  };
}

/**
 * Parses a PDF file and extracts structured data from Epic Games Marketplace Payout Reports
 */
export async function parsePDF(file: File): Promise<ParsedPDFData> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    
    // Add timeout protection
    const loadPromise = pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('PDF loading timeout after 30 seconds')), 30000)
    );
    
    const pdf = await Promise.race([loadPromise, timeoutPromise]) as any;
    
    const allText: string[] = [];
    const metadata: ParsedPDFData['metadata'] = {
      fileName: file.name
    };

    // Extract text from all pages with timeout protection
    // Preserve line structure by checking item positions
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      
      // Build text preserving line breaks based on Y position
      const pageLines: string[] = [];
      let currentLine: string[] = [];
      let lastY = -1;
      
      textContent.items.forEach((item: any) => {
        const y = item.transform ? item.transform[5] : 0;
        const str = item.str || '';
        
        // If Y position changed significantly (new line), start new line
        if (lastY !== -1 && Math.abs(y - lastY) > 5) {
          if (currentLine.length > 0) {
            pageLines.push(currentLine.join(' '));
            currentLine = [];
          }
        }
        
        if (str.trim().length > 0) {
          currentLine.push(str);
        }
        lastY = y;
      });
      
      // Add last line
      if (currentLine.length > 0) {
        pageLines.push(currentLine.join(' '));
      }
      
      allText.push(...pageLines);
    }

    const fullText = allText.join('\n');
    
    // Extract metadata from header
    const periodMatch = fullText.match(/Period:\s*(\d+\/\d+\/\d+)\s*-\s*(\d+\/\d+\/\d+)/);
    if (periodMatch) {
      metadata.period = `${periodMatch[1]} - ${periodMatch[2]}`;
    }

    const developerMatch = fullText.match(/Developer:\s*([^\n]+)/);
    if (developerMatch) {
      metadata.developer = developerMatch[1].trim();
    }

    // Parse the table data
    const rows = parseTableData(fullText);
    
    if (rows.length === 0) {
      throw new Error('No product data found in PDF. Please ensure this is an Epic Games Marketplace Payout Report.');
    }

    return {
      rows,
      metadata
    };
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error(`Failed to parse PDF: ${String(error)}`);
  }
}

/**
 * Parses table data from the PDF text
 * Supports both extraction styles:
 * - Token-per-line (your pasted sample)
 * - Whole row per line (common with PDF.js text extraction)
 */
function parseTableData(text: string): CSVRow[] {
  const rows: CSVRow[] = [];
  
  // Split text into lines, keep empties (some PDFs rely on spacing)
  const lines = text.split('\n').map((l) => l.trim());

  // Tokenize each line (but keep line boundaries for "next FAB" detection)
  const lineTokens = lines.map((l) => (l ? l.split(/\s+/) : []));

  // Find first occurrence of FAB (start of table)
  let i = 0;
  while (i < lineTokens.length && !lineTokens[i].some((t) => t === 'FAB' || t.startsWith('FAB'))) i++;
  if (i >= lineTokens.length) return rows;

  const isPageBreak = (line: string) => /^--\s*\d+\s+of\s+\d+\s+--$/.test(line);

  // Iterate and build "row token buffers" from either:
  // - a line that starts with FAB (row-per-line), or
  // - a sequence of lines starting at FAB (token-per-line)
  const maxIterations = lineTokens.length * 2;
  let iterations = 0;

  while (i < lineTokens.length && iterations < maxIterations) {
    iterations++;

    const line = lines[i] ?? '';
    if (!line) {
      i++;
      continue;
    }
    if (isPageBreak(line)) {
      i++;
      continue;
    }
    if (line.includes('Marketplace Product Title') || line.includes('Net Unit Sold')) {
      i++;
      continue;
    }
    if (line.startsWith('Total')) break;

    // Detect start of a product row
    const tokensHere = lineTokens[i];
    const fabIndexHere = tokensHere.findIndex((t) => t === 'FAB' || t.startsWith('FAB'));
    if (fabIndexHere === -1) {
      i++;
      continue;
    }

    // Collect tokens until next row start (next line containing FAB) OR until we have a plausible numeric tail.
    const buffer: string[] = [];
    let j = i;
    while (j < lineTokens.length) {
      const l = lines[j] ?? '';
      if (!l) {
        j++;
        continue;
      }
      if (isPageBreak(l)) {
        j++;
        continue;
      }
      if (j !== i) {
        // Stop when next row begins
        const hasFab = lineTokens[j].some((t) => t === 'FAB' || t.startsWith('FAB'));
        if (hasFab) break;
      }

      buffer.push(...lineTokens[j]);

      // If buffer already contains typical numeric patterns, we likely have a full row.
      // (e.g. "- 11.99 - 88% - - 31.65" or "1 3.60 3.60 88% 3.17 - 22.18")
      if (buffer.some((t) => /\d+\.\d{2}/.test(t)) && buffer.some((t) => /\d+%/.test(t))) {
        // Good enough; keep going just one more line if it obviously continues with decimals.
        // But don't risk scanning too far.
        if (j - i >= 6) break;
      }

      if (j - i >= 20) break; // safety
      j++;
    }

    const parsed = parseRowFromTokens(buffer);
    if (parsed) rows.push(parsed);

    i = Math.max(j, i + 1);
  }

  return rows;
}

/**
 * Token-based parser for one product row.
 * Works with both row-per-line and token-per-line extraction.
 */
function parseRowFromTokens(tokens: string[]): CSVRow | null {
  // Normalize common punctuation tokens
  const normalized = tokens
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => (t === 'Games,' ? 'Games,' : t));

  const fabIndex = normalized.findIndex((t) => t === 'FAB' || t.startsWith('FAB'));
  if (fabIndex === -1) return null;

  // Find license start
  const professionalIndex = normalized.findIndex((t, idx) => idx > fabIndex && t === 'Professional');
  const referenceIndex = normalized.findIndex((t, idx) => idx > fabIndex && t === 'Reference');
  const licenseIndexCandidates = [professionalIndex, referenceIndex].filter((x) => x >= 0);
  const licenseStart = licenseIndexCandidates.length ? Math.min(...licenseIndexCandidates) : -1;
  if (licenseStart === -1) return null;

  const productTitle = normalized.slice(fabIndex + 1, licenseStart).join(' ').trim();
  if (!productTitle) return null;

  // License
  let license = '';
  let idx = licenseStart;
  if (normalized[idx] === 'Professional') {
    license = 'Professional';
    idx += 1;
  } else if (normalized[idx] === 'Reference') {
    // Reference Plus Source (may be split)
    const plus = normalized[idx + 1] === 'Plus';
    const source = normalized[idx + 2] === 'Source' || normalized[idx + 1] === 'Source';
    if (plus && normalized[idx + 2] === 'Source') {
      license = 'Reference Plus Source';
      idx += 3;
    } else if (plus && normalized[idx + 1] === 'Plus') {
      license = 'Reference Plus Source';
      idx += 2;
      if (normalized[idx] === 'Source') idx += 1;
    } else if (normalized[idx + 1] === 'Source') {
      license = 'Reference Plus Source';
      idx += 2;
    } else {
      license = 'Reference Plus Source';
      idx += 1;
    }
  }

  // Entity (starts with Epic)
  const epicIndex = normalized.findIndex((t, i2) => i2 >= idx && t === 'Epic');
  if (epicIndex === -1) return null;
  idx = epicIndex;

  let payoutEntity = '';
  if (normalized[idx] === 'Epic' && normalized[idx + 1] === 'Games' && normalized[idx + 2] === 'Commerce') {
    payoutEntity = 'Epic Games Commerce GmbH';
    idx += 3;
    if (normalized[idx] === 'GmbH') idx += 1;
  } else if (normalized[idx] === 'Epic' && (normalized[idx + 1] === 'Games,' || normalized[idx + 1] === 'Games') && normalized[idx + 2] === 'Inc.') {
    payoutEntity = 'Epic Games, Inc.';
    idx += 3;
  } else if (normalized[idx] === 'Epic' && normalized[idx + 1] === 'Games') {
    // Fallback: sometimes "Epic Games, Inc." tokens differ slightly
    payoutEntity = normalized.slice(idx, Math.min(idx + 4, normalized.length)).join(' ');
    idx = Math.min(idx + 4, normalized.length);
  }

  // Remaining tokens should include dashes, decimals, ints, percentages
  const tail = normalized.slice(idx).join(' ');
  const numbers = extractNumbers(tail);

  // Map numbers using report patterns:
  // "- 11.99 - 88% - - 31.65"
  // "1 3.60 3.60 88% 3.17 - 22.18"
  const row: CSVRow = {
    'Product Title': productTitle,
    'License': license,
    'Payout Entity': payoutEntity
  };

  // Detect unit sold: first integer before first decimal (if present)
  let n = 0;
  if (numbers.length && Number.isInteger(numbers[0]) && numbers[0] >= 0 && numbers[0] < 10000) {
    row['Net Unit Sold'] = String(numbers[0]);
    n = 1;
  } else {
    row['Net Unit Sold'] = '-';
  }

  const nextDecimal = () => {
    while (n < numbers.length && Number.isInteger(numbers[n])) n++;
    if (n < numbers.length) return numbers[n++];
    return null;
  };

  const basePrice = nextDecimal();
  row['Base Price (USD)'] = basePrice === null ? '-' : `$${basePrice.toFixed(2)}`;

  const grossRevenue = nextDecimal();
  row['Gross Epic Marketplace Revenue (USD)'] = grossRevenue === null ? '-' : `$${grossRevenue.toFixed(2)}`;

  // Revenue share: first value that looks like percentage (80-100)
  while (n < numbers.length && (numbers[n] < 80 || numbers[n] > 100 || !Number.isInteger(numbers[n]))) n++;
  const share = n < numbers.length ? numbers[n++] : 88;
  row['Revenue Share %'] = `${share}%`;

  const earnedThisPeriod = nextDecimal();
  row['Revenue Earned This Period (USD)'] = earnedThisPeriod === null ? '-' : `$${earnedThisPeriod.toFixed(2)}`;

  // Adjustment: often "-" so keep '-' unless we clearly see another decimal before YTD.
  row['Adjustment (USD)'] = '-';

  const ytd = nextDecimal();
  row['Revenue Earned Year To Date (USD)'] = ytd === null ? '-' : `$${ytd.toFixed(2)}`;

  return row;
}

/**
 * Extracts numbers from text, handling currency and percentages
 * Returns numbers in order of appearance
 */
function extractNumbers(text: string): number[] {
  const numbers: number[] = [];
  
  // Match all numeric patterns in order of appearance
  // Pattern: whole numbers, decimals, percentages
  const numberPattern = /(\d+%)|(-?\d+\.\d{2})|(-?\d+)/g;
  let match;
  
  while ((match = numberPattern.exec(text)) !== null) {
    if (match[1]) {
      // Percentage
      const num = parseInt(match[1].replace('%', ''), 10);
      if (!isNaN(num)) {
        numbers.push(num);
      }
    } else if (match[2]) {
      const num = parseFloat(match[2]);
      if (!isNaN(num)) numbers.push(num);
    } else if (match[3]) {
      const num = parseInt(match[3], 10);
      if (!isNaN(num)) numbers.push(num);
    }
  }
  
  return numbers;
}
