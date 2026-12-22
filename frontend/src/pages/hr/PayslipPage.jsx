import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  RiFileTextLine, RiPrinterLine, RiBuildingLine, RiUserLine,
  RiCalendarLine, RiMoneyDollarCircleLine, RiRefreshLine
} from 'react-icons/ri';
import AppLayout from '../../components/AppLayout';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';

const formatCurrency = (val, currency = 'INR', locale = 'en-IN') => {
  const num = parseFloat(val) || 0;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0
  }).format(num);
};

const MONTHS = [
  { value: '1', label: 'January' },
  { value: '2', label: 'February' },
  { value: '3', label: 'March' },
  { value: '4', label: 'April' },
  { value: '5', label: 'May' },
  { value: '6', label: 'June' },
  { value: '7', label: 'July' },
  { value: '8', label: 'August' },
  { value: '9', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' }
];

const currentYear = new Date().getFullYear();
const currentMonth = String(new Date().getMonth() + 1);

const PayslipPage = () => {
  const { selectedCompanyId } = useAuth();
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(String(currentYear));
  const [payslips, setPayslips] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [scopeType, setScopeType] = useState('own');
  const [loading, setLoading] = useState(true);

  const fetchPayslips = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        month: selectedMonth,
        year: selectedYear
      };
      if (selectedCompanyId && selectedCompanyId !== 'all') {
        params.companyId = selectedCompanyId;
      }
      const res = await api.get('/payslips', { params });
      if (res.data?.success) {
        const list = res.data.payslips || [];
        setPayslips(list);
        setScopeType(res.data.scopeType || 'own');
        setSelectedUserId(prev => {
          if (prev && list.some(p => p.user.id === prev)) return prev;
          return list[0]?.user?.id || '';
        });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load payslips');
      setPayslips([]);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, selectedYear, selectedCompanyId]);

  useEffect(() => {
    fetchPayslips();
  }, [fetchPayslips]);

  const activeSlip = payslips.find(p => p.user.id === selectedUserId) || payslips[0] || null;
  const monthLabel = MONTHS.find(m => m.value === String(selectedMonth))?.label || '';

  return (
    <AppLayout title="Payslips">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #printable-payslip, #printable-payslip * { visibility: visible !important; }
          #printable-payslip {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            background: #ffffff !important;
            color: #111827 !important;
            border: 1px solid #d1d5db !important;
            box-shadow: none !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="page-container" style={{ maxWidth: 1020, margin: '0 auto' }}>
        {/* Header & Filters */}
        <div className="card no-print" style={{ padding: 16, marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                width: 40, height: 40, borderRadius: 10,
                background: 'rgba(99, 102, 241, 0.14)', color: '#818cf8',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.25rem'
              }}>
                <RiFileTextLine />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Employee Payslip
                </h2>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  Company-scoped monthly salary & deduction statement
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {/* Staff Selector */}
              {payslips.length > 1 && (
                <select
                  className="form-control"
                  value={selectedUserId}
                  onChange={e => setSelectedUserId(e.target.value)}
                  style={{ minWidth: 200 }}
                >
                  {payslips.map(p => (
                    <option key={p.user.id} value={p.user.id}>
                      {p.user.name} ({p.user.role})
                    </option>
                  ))}
                </select>
              )}

              {/* Month Selector (Current Month Default) */}
              <select
                className="form-control"
                value={selectedMonth}
                onChange={e => setSelectedMonth(e.target.value)}
                style={{ minWidth: 135 }}
              >
                {MONTHS.map(m => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>

              {/* Year Selector */}
              <select
                className="form-control"
                value={selectedYear}
                onChange={e => setSelectedYear(e.target.value)}
                style={{ minWidth: 95 }}
              >
                {[currentYear - 1, currentYear, currentYear + 1].map(y => (
                  <option key={y} value={String(y)}>{y}</option>
                ))}
              </select>

              <button
                className="btn btn-secondary"
                onClick={fetchPayslips}
                title="Refresh"
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <RiRefreshLine />
              </button>

              {activeSlip && (
                <button
                  className="btn btn-primary"
                  onClick={() => window.print()}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <RiPrinterLine /> Print / PDF
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Payslip Body */}
        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '60px 20px' }}>
            <div className="spinner" style={{ margin: '0 auto 12px' }} />
            <div style={{ color: 'var(--text-secondary)' }}>Generating payslip...</div>
          </div>
        ) : !activeSlip ? (
          <div className="card" style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-secondary)' }}>
            No payslip records found for {monthLabel} {selectedYear} in the selected company.
          </div>
        ) : (
          <div id="printable-payslip" className="card" style={{ padding: 28 }}>
            {/* Company Header */}
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
              flexWrap: 'wrap', gap: 16, paddingBottom: 20, borderBottom: '1px solid var(--border)'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  <RiBuildingLine style={{ color: 'var(--accent)' }} />
                  {activeSlip.company?.name || activeSlip.organization?.name || 'Company'}
                </div>
                {activeSlip.company?.address && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                    {activeSlip.company.address}
                  </div>
                )}
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  {[activeSlip.company?.email, activeSlip.company?.phone].filter(Boolean).join(' • ')}
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{
                  display: 'inline-block', padding: '4px 12px', borderRadius: 6,
                  background: 'rgba(99, 102, 241, 0.14)', color: '#818cf8',
                  fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6
                }}>
                  Salary Payslip
                </div>
                <div style={{ fontSize: '1rem', fontWeight: 700, marginTop: 6, color: 'var(--text-primary)' }}>
                  {monthLabel} {activeSlip.year}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Period: {activeSlip.startDate} to {activeSlip.endDate}
                </div>
              </div>
            </div>

            {/* Employee & Attendance Summary */}
            <div style={{
              display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 16, padding: '18px 0', borderBottom: '1px solid var(--border)'
            }}>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Employee Name</div>
                <div style={{ fontSize: '0.95rem', fontWeight: 700, marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <RiUserLine style={{ color: 'var(--accent)' }} /> {activeSlip.user.name}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{activeSlip.user.email}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Role & Department</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 600, marginTop: 2 }}>{activeSlip.user.role}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{activeSlip.user.department}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Attendance Overview</div>
                <div style={{ fontSize: '0.84rem', marginTop: 4, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <span>Present: <strong>{activeSlip.payroll.presentDays}</strong></span>
                  <span style={{ color: 'var(--danger)' }}>Absent: <strong>{activeSlip.payroll.absentDays}</strong></span>
                  <span style={{ color: '#f59e0b' }}>Half: <strong>{activeSlip.payroll.halfDays}</strong></span>
                  <span style={{ color: '#f97316' }}>Crit. Late: <strong>{activeSlip.payroll.criticalLateDays}</strong></span>
                  <span style={{ color: '#2dd4bf' }}>Holidays: <strong>{activeSlip.payroll.holidayDays || 0}</strong></span>
                  <span style={{ color: '#818cf8' }}>Sundays: <strong>{activeSlip.payroll.sundayDays || 0}</strong></span>
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Pay Basis</div>
                <div style={{ fontSize: '0.84rem', marginTop: 4 }}>
                  <RiCalendarLine style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {activeSlip.payroll.eligibleDays !== undefined && activeSlip.payroll.eligibleDays < activeSlip.payroll.daysInMonth
                    ? `${activeSlip.payroll.eligibleDays} / ${activeSlip.payroll.daysInMonth} eligible days`
                    : `${activeSlip.payroll.daysInMonth} days/month`} • {formatCurrency(activeSlip.payroll.perDaySalary)}/day
                </div>
                {activeSlip.payroll.joiningDate && (
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    Joined: {activeSlip.payroll.joiningDate}
                  </div>
                )}
                {(!activeSlip.payroll.attendanceRequired || activeSlip.payroll.deductionsEnabled === false) && (
                  <div style={{ fontSize: '0.72rem', color: 'var(--success)', marginTop: 2 }}>
                    {activeSlip.payroll.deductionsEnabled === false ? 'Company Deductions Disabled (0 deductions)' : 'Attendance Exempt (0 deductions)'}
                  </div>
                )}
              </div>
            </div>

            {/* Earnings vs Deductions */}
            <div style={{
              display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: 20, marginTop: 22
            }}>
              {/* Earnings */}
              <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 16 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--success)', marginBottom: 12 }}>
                  Earnings
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px dashed var(--border)' }}>
                  <span>Basic / Base Salary</span>
                  <strong>{formatCurrency(activeSlip.payroll.baseSalary)}</strong>
                </div>
                {activeSlip.payroll.eligibleDays !== undefined && activeSlip.payroll.eligibleDays < activeSlip.payroll.daysInMonth && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px dashed var(--border)', fontSize: '0.86rem', color: '#f59e0b' }}>
                    <span>Joining-Date Pro-Rata ({activeSlip.payroll.eligibleDays}/{activeSlip.payroll.daysInMonth} days)</span>
                    <strong>{formatCurrency(activeSlip.payroll.proratedBaseSalary ?? activeSlip.payroll.baseSalary)}</strong>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0 0', fontWeight: 800 }}>
                  <span>Gross Earnings</span>
                  <span style={{ color: 'var(--success)' }}>{formatCurrency(activeSlip.payroll.proratedBaseSalary ?? activeSlip.payroll.baseSalary)}</span>
                </div>
              </div>

              {/* Deductions */}
              <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 16 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--danger)', marginBottom: 12 }}>
                  Deductions
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: '0.88rem' }}>
                  <span>Absent ({activeSlip.payroll.absentDays} days)</span>
                  <span>{formatCurrency(activeSlip.payroll.absentDeduction)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: '0.88rem' }}>
                  <span>Half Day ({activeSlip.payroll.halfDays} days)</span>
                  <span>{formatCurrency(activeSlip.payroll.halfDayDeduction)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: '0.88rem' }}>
                  <span>Applied Free Leave (Paid)</span>
                  <span style={{ color: '#38bdf8', fontWeight: 600 }}>{activeSlip.payroll.paidLeaveDays} / {activeSlip.payroll.monthlyQuota} d</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: '0.88rem' }}>
                  <span>Late Absorbed by Free Leave</span>
                  <span style={{ color: '#c084fc', fontWeight: 600 }}>{activeSlip.payroll.lateQuotaDeductionDays || 0} d (₹0 cut)</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: '0.88rem' }}>
                  <span>Late Salary Cut ({activeSlip.payroll.lateSalaryDeductionDays} cut day(s))</span>
                  <span>{formatCurrency(activeSlip.payroll.lateDeduction)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0 10px', fontSize: '0.88rem', borderBottom: '1px dashed var(--border)' }}>
                  <span>Excess Leave / LOP ({activeSlip.payroll.leaveLOPDays} days)</span>
                  <span>{formatCurrency(activeSlip.payroll.lopDeduction)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0 0', fontWeight: 800 }}>
                  <span>Total Deductions ({activeSlip.payroll.totalDeductionDays} days)</span>
                  <span style={{ color: 'var(--danger)' }}>-{formatCurrency(activeSlip.payroll.totalDeductionAmount)}</span>
                </div>
              </div>
            </div>

            {/* Net Payable Banner */}
            <div style={{
              marginTop: 22, padding: '18px 22px', borderRadius: 12,
              background: 'rgba(34, 197, 94, 0.1)', border: '1px solid rgba(34, 197, 94, 0.25)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <RiMoneyDollarCircleLine style={{ fontSize: '1.6rem', color: 'var(--success)' }} />
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
                    Net Payable Salary ({monthLabel} {activeSlip.year})
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    {scopeType === 'own' ? 'Personal Statement' : 'Verified Payroll Computation'}
                  </div>
                </div>
              </div>
              <div style={{ fontSize: '1.75rem', fontWeight: 900, color: 'var(--success)' }}>
                {formatCurrency(activeSlip.payroll.netPayableSalary)}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default PayslipPage;
