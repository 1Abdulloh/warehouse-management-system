import { useState, useEffect } from 'react';

import { debtApi, customerApi } from '../api';

import Modal from '../components/Modal';



interface DebtRow {

  date: string;

  description: string;

  increase: number;

  decrease: number;

  balance: number;

}



interface CustomerLedger {

  customer_name: string;

  customer_phone: string;

  initial_debt: number;

  rows: DebtRow[];

  final_balance: number;

}



interface Customer {

  id: number;

  full_name: string;

}



export default function DebtReport() {

  const [report, setReport] = useState<CustomerLedger[]>([]);

  const [customers, setCustomers] = useState<Customer[]>([]);

  const [showPayment, setShowPayment] = useState(false);

  const [paymentForm, setPaymentForm] = useState({ customer_id: 0, amount: 0, comment: '' });

  const [msg, setMsg] = useState('');



  useEffect(() => { load(); }, []);



  const load = async () => {

    const [r, c] = await Promise.all([debtApi.report(), customerApi.list()]);

    setReport(r.data);

    setCustomers(c.data);

  };



  const downloadPdf = async () => {
    try {
      await debtApi.downloadPdf();
    } catch {
      setMsg('Ошибка загрузки PDF');
    }
  };



  const submitPayment = async () => {

    await debtApi.addPayment(paymentForm);

    setMsg('Платёж зарегистрирован');

    setShowPayment(false);

    setPaymentForm({ customer_id: 0, amount: 0, comment: '' });

    load();

  };



  return (

    <div>

      <div className="section-header">

        <h2>Ведомость по контрагентам</h2>

        <div className="header-actions">

          <button className="btn-outline" onClick={() => setShowPayment(true)}>Зарегистрировать платёж</button>

          <button className="btn-primary" onClick={downloadPdf}>Скачать PDF</button>

        </div>

      </div>



      {msg && <div className="alert alert-success">{msg}</div>}



      <div className="card" style={{ marginBottom: 16 }}>

        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>

          Общие взаиморасчёты с клиентами, покупавшими в долг. Отчёт можно скачать в PDF для отправки.

        </p>

      </div>



      {report.length === 0 ? (

        <div className="card empty-state">Нет данных о долгах клиентов</div>

      ) : (

        report.map((ledger) => (

          <div key={ledger.customer_name} className="card" style={{ marginBottom: 16 }}>

            <h3>Ведомость по контрагентам: Общие взаиморасчёты</h3>

            <p><strong>Клиент:</strong> {ledger.customer_name}</p>

            <p><strong>Телефон:</strong> {ledger.customer_phone}</p>

            <p><strong>Нач. долг клиента:</strong> {ledger.initial_debt.toFixed(2)} ₽</p>



            <div className="table-wrap" style={{ marginTop: 12 }}>

              <table className="table">

                <thead>

                  <tr>

                    <th>Дата</th>

                    <th>Описание</th>

                    <th>Увеличение долга</th>

                    <th>Уменьшение долга</th>

                    <th>Долг клиента</th>

                  </tr>

                </thead>

                <tbody>

                  {ledger.rows.map((row, i) => (

                    <tr key={i}>

                      <td>{row.date}</td>

                      <td>{row.description}</td>

                      <td>{row.increase > 0 ? `${row.increase.toFixed(2)} ₽` : '—'}</td>

                      <td>{row.decrease > 0 ? `${row.decrease.toFixed(2)} ₽` : '—'}</td>

                      <td><strong>{row.balance.toFixed(2)} ₽</strong></td>

                    </tr>

                  ))}

                  <tr style={{ background: 'var(--bg-secondary)' }}>

                    <td colSpan={4}><strong>Итого долг клиента</strong></td>

                    <td><strong>{ledger.final_balance.toFixed(2)} ₽</strong></td>

                  </tr>

                </tbody>

              </table>

            </div>

          </div>

        ))

      )}



      {showPayment && (

        <Modal title="Регистрация платежа" onClose={() => setShowPayment(false)}>

          <div className="form-group">

            <label>Клиент</label>

            <select

              value={paymentForm.customer_id}

              onChange={(e) => setPaymentForm({ ...paymentForm, customer_id: +e.target.value })}

            >

              <option value={0}>Выберите клиента</option>

              {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}

            </select>

          </div>

          <div className="form-group">

            <label>Сумма (₽)</label>

            <input type="number" min={0} value={paymentForm.amount || ''} onChange={(e) => setPaymentForm({ ...paymentForm, amount: +e.target.value })} />

          </div>

          <div className="form-group">

            <label>Комментарий</label>

            <input value={paymentForm.comment} onChange={(e) => setPaymentForm({ ...paymentForm, comment: e.target.value })} />

          </div>

          <button className="btn-primary" onClick={submitPayment} disabled={!paymentForm.customer_id || !paymentForm.amount}>

            Зарегистрировать

          </button>

        </Modal>

      )}

    </div>

  );

}

