import { useState, useEffect } from 'react';

import { notificationApi, unsoldApi } from '../api';

import { Notification } from '../types';

import Modal from './Modal';

import { Bell } from 'lucide-react';



export default function NotificationsModal() {

  const [open, setOpen] = useState(false);

  const [notifications, setNotifications] = useState<Notification[]>([]);

  const [replyText, setReplyText] = useState<Record<number, string>>({});



  const load = async () => {

    try {

      const res = await notificationApi.list();

      setNotifications(res.data);

    } catch { /* ignore */ }

  };



  useEffect(() => {

    load();

    const timer = setInterval(load, 30000);

    return () => clearInterval(timer);

  }, []);



  const dismiss = async (id: number) => {

    const comment = replyText[id];

    if (comment) await notificationApi.reply(id, comment);

    await notificationApi.delete(id);

    load();

  };



  const resolveUnsold = async (alertId: number, action: string, notifId: number) => {

    await unsoldApi.resolve(alertId, action);

    await notificationApi.delete(notifId);

    load();

  };



  const count = notifications.length;



  return (

    <>

      <button className="icon-btn notif-bell" onClick={() => { setOpen(true); load(); }} title="Сообщения">

        <Bell size={18} />

        {count > 0 && <span className="notif-badge">{count > 99 ? '99+' : count}</span>}

        <span className="notif-bell-label">Сообщения</span>

      </button>



      {open && (

        <Modal title={`Сообщения (${count})`} onClose={() => setOpen(false)} wide>

          {notifications.length === 0 ? (

            <div className="empty-state">Нет новых сообщений</div>

          ) : (

            <div className="notif-list">

              {notifications.map((n) => (

                <div key={n.id} className="notif-item">

                  <div className="notif-item-header">

                    <strong>{n.title}</strong>

                    <span className="badge badge-info">{n.source || 'office'}</span>

                  </div>

                  <p className="notif-item-msg">{n.message}</p>

                  <div className="notif-item-time">

                    {new Date(n.created_at).toLocaleString('ru-RU')}

                  </div>

                  {n.extra_data?.type === 'unsold_product' && n.extra_data?.alert_id ? (

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>

                      <button className="btn-outline" onClick={() => resolveUnsold(n.extra_data!.alert_id as number, 'markdown', n.id)}>Уценка</button>

                      <button className="btn-outline" onClick={() => resolveUnsold(n.extra_data!.alert_id as number, 'remove', n.id)}>Списать</button>

                      <button className="btn-primary" onClick={() => resolveUnsold(n.extra_data!.alert_id as number, 'ok', n.id)}>Всё ОК</button>

                    </div>

                  ) : (

                    <>

                      <input

                        className="notif-reply-input"

                        placeholder="Обратный комментарий (необязательно)..."

                        value={replyText[n.id] || ''}

                        onChange={(e) => setReplyText({ ...replyText, [n.id]: e.target.value })}

                      />

                      <button className="btn-outline notif-dismiss-btn" onClick={() => dismiss(n.id)}>

                        ✕ Закрыть

                      </button>

                    </>

                  )}

                </div>

              ))}

            </div>

          )}

        </Modal>

      )}

    </>

  );

}

