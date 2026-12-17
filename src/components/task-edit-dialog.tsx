import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { fmtDate } from "@/lib/tracker/format";
import {
  berlinToday,
  GEWERBE_METHOD_LABELS,
  GEWERBE_METHODS,
  gewerbeUnknownAllowed,
  prepareSave,
  type Reg,
  type RegMap,
} from "@/lib/tracker/logic";
import { STATUSES, STATUS_LABELS, TASKS, type Status, type TaskId } from "@/lib/tracker/tasks";

interface Props {
  taskId: TaskId;
  regs: RegMap;
  userId: string;
  onClose: () => void;
}

function DateField(props: {
  id: string;
  label: string;
  value: string | null;
  unknown: boolean;
  today: string;
  onChange: (value: string | null, unknown: boolean) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={props.id}>{props.label}</Label>
      <Input
        id={props.id}
        type="date"
        max={props.today}
        value={props.value ?? ""}
        disabled={props.unknown}
        onChange={(e) => props.onChange(e.target.value || null, false)}
        className="font-mono"
      />
      <div className="flex items-center gap-2">
        <Checkbox
          id={`${props.id}-unknown`}
          checked={props.unknown}
          onCheckedChange={(checked) => props.onChange(null, checked === true)}
        />
        <Label htmlFor={`${props.id}-unknown`} className="text-sm font-normal text-muted-foreground">
          Дата неизвестна
        </Label>
      </div>
    </div>
  );
}

export function TaskEditDialog({ taskId, regs, userId, onClose }: Props) {
  const task = TASKS[taskId];
  const today = berlinToday();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Reg>(regs[taskId]);
  const [error, setError] = useState<string | null>(null);

  const patch = (changes: Partial<Reg>) => {
    setDraft((d) => ({ ...d, ...changes }));
    setError(null);
  };

  const fragebogen = regs.fragebogen;
  const fragebogenSent = fragebogen.status === "done" ? fragebogen.completed_on : null;
  const autoStart = taskId === "steuernummer" && Boolean(fragebogenSent);

  function changeStatus(status: Status) {
    const changes: Partial<Reg> = { status };
    // По умолчанию предлагаем сегодняшнюю дату, её можно изменить.
    if (status === "waiting" && !autoStart && !draft.submitted_on && !draft.submitted_unknown) {
      changes.submitted_on = today;
    }
    if (status === "done" && !draft.completed_on && !draft.completed_unknown) changes.completed_on = today;
    patch(changes);
  }

  const save = useMutation({
    mutationFn: async (rows: Reg[]) => {
      const payload = rows.map((r) => ({
        student_id: userId,
        task_id: r.task_id,
        status: r.status,
        submitted_on: r.submitted_on,
        submitted_unknown: r.submitted_unknown,
        completed_on: r.completed_on,
        completed_unknown: r.completed_unknown,
        gewerbe_method: r.gewerbe_method,
        office: r.office,
        ust_requested: r.ust_requested,
        start_source: r.start_source,
      }));
      const { error: saveError } = await supabase
        .from("registrations")
        .upsert(payload, { onConflict: "student_id,task_id" });
      if (saveError) throw new Error(saveError.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["registrations", userId] });
      toast.success("Сохранено");
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Не удалось сохранить. Попробуйте ещё раз."),
  });

  function onSave() {
    const office = draft.office?.trim() ?? "";
    const result = prepareSave(regs, { ...draft, office: office || null }, today);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (result.rows.length === 0) {
      onClose();
      return;
    }
    save.mutate(result.rows);
  }

  const showStart = draft.status === "in_progress" || draft.status === "waiting" || draft.status === "done";
  const showEnd = draft.status === "done";
  const unknownMethodAllowed = gewerbeUnknownAllowed(regs.gewerbe, draft);
  const statuses = STATUSES.filter((s) => s !== "not_required" || task.optional);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{task.title}</DialogTitle>
          <DialogDescription>
            {task.orderHint} Укажите фактические даты событий. Будущие даты не допускаются.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="task-status">Статус</Label>
            <Select value={draft.status} onValueChange={(v) => changeStatus(v as Status)}>
              <SelectTrigger id="task-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {statuses.map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {showStart &&
            (autoStart ? (
              <div className="space-y-1">
                <p className="text-sm font-medium">{task.startLabel}</p>
                <p className="font-mono text-sm">{fmtDate(fragebogenSent)}</p>
                <p className="text-sm text-muted-foreground">
                  Переносится автоматически из даты отправки Fragebogen.
                </p>
              </div>
            ) : taskId === "steuernummer" ? (
              <div className="space-y-1.5">
                <p className="text-sm font-medium">{task.startLabel}</p>
                <p className="text-sm text-muted-foreground">
                  Заполнится автоматически, когда вы отметите отправку Fragebogen. Если анкета отправлена до курса и
                  дата не сохранилась, отметьте «Дата неизвестна».
                </p>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="start-unknown"
                    checked={draft.submitted_unknown}
                    onCheckedChange={(c) => patch({ submitted_unknown: c === true, submitted_on: null })}
                  />
                  <Label htmlFor="start-unknown" className="text-sm font-normal text-muted-foreground">
                    Дата неизвестна
                  </Label>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <DateField
                  id="start-date"
                  label={task.startLabel}
                  value={draft.submitted_on}
                  unknown={draft.submitted_unknown}
                  today={today}
                  onChange={(value, unknown) => patch({ submitted_on: value, submitted_unknown: unknown })}
                />
                {taskId === "ust_id" && draft.start_source === "fragebogen" && (
                  <p className="text-sm text-muted-foreground">
                    Дата взята из Fragebogen. Если номер запрошен отдельно, укажите фактическую дату запроса.
                  </p>
                )}
              </div>
            ))}

          {showEnd && (
            <DateField
              id="end-date"
              label={task.endLabel}
              value={draft.completed_on}
              unknown={draft.completed_unknown}
              today={today}
              onChange={(value, unknown) => patch({ completed_on: value, completed_unknown: unknown })}
            />
          )}

          {taskId === "fragebogen" && showEnd && (
            <div className="flex items-start gap-2">
              <Checkbox
                id="ust-requested"
                className="mt-0.5"
                checked={draft.ust_requested === true}
                onCheckedChange={(c) => patch({ ust_requested: c === true })}
              />
              <Label htmlFor="ust-requested" className="text-sm leading-snug font-normal">
                В анкете запрошен USt-IdNr.
              </Label>
            </div>
          )}

          {taskId === "gewerbe" && showStart && (
            <div className="space-y-1.5">
              <Label htmlFor="gewerbe-method">Способ подачи (обязательно)</Label>
              <Select value={draft.gewerbe_method ?? ""} onValueChange={(v) => patch({ gewerbe_method: v })}>
                <SelectTrigger id="gewerbe-method">
                  <SelectValue placeholder="Выберите способ" />
                </SelectTrigger>
                <SelectContent>
                  {GEWERBE_METHODS.filter((m) => m !== "unknown" || unknownMethodAllowed).map((m) => (
                    <SelectItem key={m} value={m}>
                      {GEWERBE_METHOD_LABELS[m]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-sm text-muted-foreground">
                {unknownMethodAllowed
                  ? "Если регистрация старая и способ не вспомнить, выберите «Неизвестно»."
                  : "«Неизвестно» доступно только для старых регистраций с неизвестной датой подачи."}
              </p>
            </div>
          )}

          {showStart && (
            <div className="space-y-1.5">
              <Label htmlFor="office">Город / ведомство (необязательно)</Label>
              <Input
                id="office"
                value={draft.office ?? ""}
                maxLength={120}
                onChange={(e) => patch({ office: e.target.value })}
              />
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-sm border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Отмена
          </Button>
          <Button onClick={onSave} disabled={save.isPending}>
            Сохранить
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
