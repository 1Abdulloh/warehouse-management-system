import { useState, useEffect } from 'react';

import { reportApi, saleApi, orgApi } from '../api';

import { Organization } from '../types';

import { useApp } from '../context/AppContext';

import Modal from '../components/Modal';

import ReceiptView, { ReceiptData } from '../components/ReceiptView';



interface DailyReport {

  id: number;

  store_id: number;

  report_date: string;

  total_sales: number;

  total_amount: number;

  receipts: Array<{

    id?: number;

    number: string;

    display_number?: string;

    amount: number;

    time: string;

    items?: ReceiptData['items'];

    cashier_name?: string;

  }>;

  sent_to_office: boolean;

}



interface SaleHistory {

  id: number;

  receipt_number: string;

  total_amount: number;

  sale_date: string;

  cashier_name: string;

  customer_name?: string;

  is_guest_customer?: boolean;

  items: ReceiptData['items'];

}



function formatDateRu(iso: string) {

  const d = new Date(iso.includes('T') ? iso : iso + 'T00:00:00');

  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });

}



function toDateKey(iso: string) {

  return iso.split('T')[0];

}



export default function Reports() {

  const [reports, setReports] = useState<DailyReport[]>([]);

  const [dates, setDates] = useState<string[]>([]);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const [daySales, setDaySales] = useState<SaleHistory[]>([]);

  const [stores, setStores] = useState<Organization[]>([]);

  const [selectedStore, setSelectedStore] = useState(0);

  const [viewReceipt, setViewReceipt] = useState<ReceiptData | null>(null);

  const [successMsg, setSuccessMsg] = useState('');

  const [errorMsg, setErrorMsg] = useState('');

  const { user } = useApp();

  const canGenerate = ['store_manager', 'seller', 'director', 'deputy_director', 'accountant'].includes(user?.role || '');



  useEffect(() => { load(); }, []);



  const load = async () => {

    const [r, o] = await Promise.all([reportApi.daily(), orgApi.list()]);

    setReports(r.data);

    const storeList = o.data.filter((s: Organization) => s.org_type === 'store');

    setStores(storeList);

    const sid = storeList[0]?.id || 0;

    if (sid) {

      setSelectedStore(sid);

      loadDates(sid);

    }

  };



  const loadDates = async (storeId: number) => {

    const res = await saleApi.dates(storeId);

    setDates(res.data);

    setSelectedDate(null);

    setDaySales([]);

  };



  const selectDate = async (dateKey: string) => {

    setSelectedDate(dateKey);

    const res = await saleApi.byDate(dateKey, selectedStore);

    setDaySales(res.data);

  };



  const openReceipt = (sale: SaleHistory) => {

    setViewReceipt({

      id: sale.id,

      receipt_number: sale.receipt_number,

      display_number: `Чек №${sale.id}`,

      total_amount: sale.total_amount,

      sale_date: sale.sale_date,

      cashier_name: sale.cashier_name,

      customer_name: sale.customer_name,

      is_guest_customer: sale.is_guest_customer,

      items: sale.items,

    });

  };



  const openReportReceipt = (rec: DailyReport['receipts'][0]) => {

    setViewReceipt({

      id: rec.id,

      receipt_number: rec.number,

      display_number: rec.display_number || rec.number,

      total_amount: rec.amount,

      sale_date: rec.time,

      cashier_name: rec.cashier_name,

      items: rec.items || [],

    });

  };



  const generateReport = async () => {

    try {

      await reportApi.generate(selectedStore);

      setSuccessMsg('Отчёт за сегодня сформирован');

      load();

    } catch {

      setErrorMsg('Ошибка формирования отчёта');

    }

  };



  const generateAndSend = async () => {

    try {

      const res = await reportApi.generateAndSend(selectedStore);

      setSuccessMsg(res.data.message || 'Отчёт сформирован и отправлен в офис');

      load();

    } catch {

      setErrorMsg('Ошибка отправки отчёта');

    }

  };



  const sendToOffice = async (id: number) => {

    try {

      const res = await reportApi.send(id);

      setSuccessMsg(res.data.message || 'Отчёт отправлен в офис');

      load();

    } catch {

      setErrorMsg('Ошибка отправки');

    }

  };



  const getStoreName = (id: number) => stores.find((s) => s.id === id)?.name || `#${id}`;



  const reportDates = [...new Set(reports.map((r) => toDateKey(r.report_date)))].sort().reverse();

  const [selectedReportDate, setSelectedReportDate] = useState<string | null>(null);

  const reportsForDate = selectedReportDate

    ? reports.filter((r) => toDateKey(r.report_date) === selectedReportDate)

    : [];



  return (

    <div>

      <div className="section-header">

        <h2>Отчёты</h2>

        {canGenerate && (

          <div className="header-actions">

            <select value={selectedStore} onChange={(e) => setSelectedStore(+e.target.value)} style={{ width: 180 }}>

              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}

            </select>

            <button className="btn-outline" onClick={generateReport}>Сформировать отчёт</button>

            <button className="btn-primary" onClick={generateAndSend}>Сформировать и отправить</button>

          </div>

        )}

      </div>



      {successMsg && <div className="alert alert-success">{successMsg}</div>}

      {errorMsg && <div className="alert alert-error">{errorMsg}</div>}



      <div className="card" style={{ marginBottom: 20 }}>

        <div className="section-header" style={{ marginBottom: 12 }}>

          <h3>История продаж (чеки)</h3>

          <select

            value={selectedStore}

            onChange={(e) => { setSelectedStore(+e.target.value); loadDates(+e.target.value); }}

            style={{ width: 180 }}

          >

            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}

          </select>

        </div>



        {!selectedDate ? (

          <div>

            <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 12 }}>

              Выберите дату, чтобы увидеть чеки за этот день:

            </p>

            {dates.length === 0 ? (

              <div className="empty-state">Продаж пока нет</div>

            ) : (

              <div className="date-grid">

                {dates.map((d) => (

                  <button key={d} className="date-btn" onClick={() => selectDate(d)}>

                    {formatDateRu(d)}

                  </button>

                ))}

              </div>

            )}

          </div>

        ) : (

          <div>

            <button className="btn-outline" style={{ marginBottom: 12 }} onClick={() => { setSelectedDate(null); setDaySales([]); }}>

              ← Назад к датам

            </button>

            <h4 style={{ marginBottom: 12 }}>Чеки за {formatDateRu(selectedDate)}</h4>

            <div className="table-wrap">

              <table className="table">

                <thead>

                  <tr><th>№</th><th>Чек</th><th>Кассир</th><th>Клиент</th><th>Сумма</th><th>Время</th><th></th></tr>

                </thead>

                <tbody>

                  {daySales.map((s) => (

                    <tr key={s.id}>

                      <td>{s.id}</td>

                      <td>{s.receipt_number}</td>

                      <td>{s.cashier_name}</td>

                      <td>

                        {s.is_guest_customer ? <span className="badge badge-warning">Гость</span> : (s.customer_name || '—')}

                      </td>

                      <td>{s.total_amount} ₽</td>

                      <td>{new Date(s.sale_date).toLocaleTimeString('ru-RU')}</td>

                      <td>

                        <button className="btn-outline" onClick={() => openReceipt(s)}>Открыть чек</button>

                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

            {daySales.length === 0 && <div className="empty-state">Чеков за эту дату нет</div>}

          </div>

        )}

      </div>



      <div className="card" style={{ marginBottom: 20 }}>

        <h3 style={{ marginBottom: 12 }}>Ежедневные отчёты</h3>

        {!selectedReportDate ? (

          <div>

            <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 12 }}>

              Выберите дату отчёта:

            </p>

            {reportDates.length === 0 ? (

              <div className="empty-state">Отчёты пока не сформированы</div>

            ) : (

              <div className="date-grid">

                {reportDates.map((d) => (

                  <button key={d} className="date-btn" onClick={() => setSelectedReportDate(d)}>

                    {formatDateRu(d)}

                  </button>

                ))}

              </div>

            )}

          </div>

        ) : (

          <div>

            <button className="btn-outline" style={{ marginBottom: 12 }} onClick={() => setSelectedReportDate(null)}>

              ← Назад к датам

            </button>

            {reportsForDate.map((r) => (

              <div key={r.id} style={{ marginBottom: 16, paddingBottom: 16, borderBottom: '1px solid var(--border)' }}>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>

                  <div>

                    <h4>{getStoreName(r.store_id)} — {formatDateRu(r.report_date)}</h4>

                    <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>

                      Продаж: {r.total_sales} | Сумма: {r.total_amount.toLocaleString()} ₽

                    </p>

                  </div>

                  <div>

                    {r.sent_to_office ? (

                      <span className="badge badge-success">Отправлен в офис</span>

                    ) : (

                      <button className="btn-primary" onClick={() => sendToOffice(r.id)}>Отправить в офис</button>

                    )}

                  </div>

                </div>

                {r.receipts.length > 0 && (

                  <div className="table-wrap" style={{ marginTop: 12 }}>

                    <table className="table">

                      <thead><tr><th>№</th><th>Номер чека</th><th>Сумма</th><th>Время</th><th></th></tr></thead>

                      <tbody>

                        {r.receipts.map((rec, i) => (

                          <tr key={rec.id || i}>

                            <td>{rec.display_number || `Чек ${i + 1}`}</td>

                            <td>{rec.number}</td>

                            <td>{rec.amount} ₽</td>

                            <td>{rec.time ? new Date(rec.time).toLocaleTimeString('ru-RU') : '—'}</td>

                            <td>

                              <button className="btn-outline" onClick={() => openReportReceipt(rec)}>Открыть</button>

                            </td>

                          </tr>

                        ))}

                      </tbody>

                    </table>

                  </div>

                )}

              </div>

            ))}

          </div>

        )}

      </div>



      {viewReceipt && (

        <Modal title="Товарный чек" onClose={() => setViewReceipt(null)} wide>

          <ReceiptView receipt={viewReceipt} />

        </Modal>

      )}

    </div>

  );

}

