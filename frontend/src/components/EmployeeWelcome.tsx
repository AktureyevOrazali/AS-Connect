import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/auth";
import { communityApi } from "../api/community";
import { DialogShell } from "./DialogShell";
import "./EmployeeWelcome.css";

const welcomeMessage = {
  title: "Добро пожаловать в группу компаний «Азия-Сервис»!",
  salutation: "Уважаемый коллега!",
  paragraphs: [
    "Мы рады приветствовать Вас в нашей команде!",
    "Сегодня начинается новый этап Вашего профессионального пути, и мы рады, что Вы стали частью группы компаний «Азия-Сервис».",
    "Мы ценим профессионализм, ответственность, инициативность, взаимное уважение и стремление к развитию. Для нас каждый сотрудник — важная часть команды, которая своим трудом и вкладом помогает достигать общих целей.",
    "Мы стремимся создавать комфортную рабочую атмосферу, в которой каждый сотрудник может раскрыть свой потенциал, реализовать идеи и профессионально развиваться.",
    "В период адаптации Ваши коллеги, непосредственный руководитель и HR-служба помогут Вам познакомиться с компанией, ее корпоративной культурой и рабочими процессами. Не стесняйтесь задавать вопросы, предлагать идеи и проявлять инициативу.",
    "На нашем корпоративном портале AS Connect Вы сможете знакомиться с актуальной информацией, внутренними документами, новостями и достижениями нашей команды по мере наполнения портала.",
    "Желаем Вам успешной адаптации, интересных задач, профессиональных достижений и плодотворной работы!",
    "Вместе мы создаем будущее нашей компании!",
    "Добро пожаловать в команду «Азия-Сервис»!",
    "С уважением и наилучшими пожеланиями,\nГруппа компаний «Азия-Сервис»\nHR-служба",
  ],
};

const birthdayMessage = {
  title: "🎉 С днём рождения!",
  salutation: "Дорогой коллега!",
  paragraphs: [
    "От всей души поздравляем Вас с днём рождения от имени группы компаний «Азия-Сервис»!",
    "Желаем крепкого здоровья, семейного благополучия, неиссякаемой энергии, вдохновения и новых профессиональных достижений!",
    "Пусть каждый день будет наполнен яркими событиями, приятными встречами и положительными эмоциями. Пусть все поставленные цели достигаются, мечты сбываются, а рядом всегда будут близкие люди и надежные коллеги.",
    "Благодарим Вас за вклад в развитие нашей компании и за то, что Вы являетесь частью нашей большой команды!",
    "Пусть успех сопутствует Вам во всех начинаниях, а каждый новый год жизни открывает еще больше возможностей и перспектив!",
    "Счастья, процветания и исполнения желаний!",
  ],
};

export function EmployeeWelcome({ onStartTour }: { onStartTour?: () => void }) {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const client = useQueryClient();
  const key = ["employee-events", user?.id];
  const { data } = useQuery({
    queryKey: key,
    queryFn: communityApi.employeeEvents,
    enabled: !!user?.personId && !user.isDemo && !user.mustChangePassword,
    refetchInterval: 60_000,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!data || (!data.welcome && !data.birthday)) return null;
  const { birthday } = data;
  const message = birthday ? birthdayMessage : welcomeMessage;

  const close = async (destination?: 'community' | 'tour') => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (birthday) await communityApi.acknowledgeBirthday(birthday);
      else await communityApi.acknowledgeWelcome();
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<typeof data>(key, (events) =>
        events && (birthday ? { ...events, birthday: null } : { ...events, welcome: false }),
      );
      if (destination === 'community') navigate("/community");
      if (destination === 'tour') onStartTour?.();
    } catch {
      setError("Не удалось сохранить закрытие окна. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogShell
      key={message.title}
      isOpen
      onClose={() => void close()}
      title={message.title}
      className="employee-welcome"
    >
      <div className="modal-body employee-welcome-body" tabIndex={0}>
        <h2>{message.salutation}</h2>
        {message.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      </div>
      <div className="modal-foot">
        {error && <p role="alert" className="employee-welcome-error">{error}</p>}
        {!birthday && (
          <button type="button" className="btn btn-light" disabled={busy} onClick={() => void close('community')}>
            Познакомиться с коллегами
          </button>
        )}
        {!birthday && onStartTour && <button type="button" className="btn btn-light" disabled={busy} onClick={() => void close('tour')}>Показать инструкцию</button>}
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void close()}>
          {birthday ? "Спасибо!" : "Начать работу"}
        </button>
      </div>
    </DialogShell>
  );
}
