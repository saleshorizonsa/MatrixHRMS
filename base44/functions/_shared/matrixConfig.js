/**
 * MatrixHRMS - company-wide calculation configuration.
 *
 * This file exists so the wage base is defined ONCE. Every EOSB, GOSI,
 * overtime and leave calculation reads from here.
 *
 * Copy this file to base44/functions/_shared/matrixConfig.js as well.
 * The two MUST stay identical. A drift test guards this.
 */
import { DEFAULT_CONFIG } from './saudiLaborCalculations.js';

export const MATRIX_CONFIG = {
  ...DEFAULT_CONFIG,
  wageBase: {
    // Article 2 defines "wage" as basic plus all fixed allowances. Many Saudi
    // contracts use a narrower base. THIS MUST MATCH YOUR EMPLOYMENT CONTRACT.
    // Confirm with your payroll consultant before go-live.
    eosb:     ['basic_salary', 'housing_allowance', 'transport_allowance'],
    leave:    ['basic_salary', 'housing_allowance', 'transport_allowance'],
    overtime: ['basic_salary'],   // Art. 107 premium is on the basic wage
  },
};
