-- Fictional catalog for the new competition project only.
begin;
insert into public.institutions(id,name_fr,name_ar,category) values ('10000000-0000-4000-8000-000000000001','Maison citoyenne Démo','دار المواطن التجريبية','government') on conflict(id) do nothing;
insert into public.services(id,institution_id,name_fr,name_ar,ticket_prefix) values('20000000-0000-4000-8000-000000000010','10000000-0000-4000-8000-000000000001','Identité','الهوية','A') on conflict(id) do nothing;
insert into public.services(id,institution_id,name_fr,name_ar,ticket_prefix) values('20000000-0000-4000-8000-000000000011','10000000-0000-4000-8000-000000000001','Documents administratifs','الوثائق الإدارية','B') on conflict(id) do nothing;
insert into public.services(id,institution_id,name_fr,name_ar,ticket_prefix) values('20000000-0000-4000-8000-000000000012','10000000-0000-4000-8000-000000000001','Assistance','مساعدة المواطنين','C') on conflict(id) do nothing;
insert into public.institutions(id,name_fr,name_ar,category) values ('10000000-0000-4000-8000-000000000002','Centre de santé Démo','المركز الصحي التجريبي','healthcare') on conflict(id) do nothing;
insert into public.services(id,institution_id,name_fr,name_ar,ticket_prefix) values('20000000-0000-4000-8000-000000000020','10000000-0000-4000-8000-000000000002','Consultations','الاستشارات','A') on conflict(id) do nothing;
insert into public.services(id,institution_id,name_fr,name_ar,ticket_prefix) values('20000000-0000-4000-8000-000000000021','10000000-0000-4000-8000-000000000002','Accueil','الاستقبال','B') on conflict(id) do nothing;
insert into public.services(id,institution_id,name_fr,name_ar,ticket_prefix) values('20000000-0000-4000-8000-000000000022','10000000-0000-4000-8000-000000000002','Rendez-vous','المواعيد','C') on conflict(id) do nothing;
insert into public.institutions(id,name_fr,name_ar,category) values ('10000000-0000-4000-8000-000000000003','Agence bancaire Démo','الوكالة المصرفية التجريبية','banking') on conflict(id) do nothing;
insert into public.services(id,institution_id,name_fr,name_ar,ticket_prefix) values('20000000-0000-4000-8000-000000000030','10000000-0000-4000-8000-000000000003','Accueil clientèle','خدمة العملاء','A') on conflict(id) do nothing;
insert into public.services(id,institution_id,name_fr,name_ar,ticket_prefix) values('20000000-0000-4000-8000-000000000031','10000000-0000-4000-8000-000000000003','Ouverture de compte','فتح الحساب','B') on conflict(id) do nothing;
insert into public.services(id,institution_id,name_fr,name_ar,ticket_prefix) values('20000000-0000-4000-8000-000000000032','10000000-0000-4000-8000-000000000003','Opérations','العمليات المصرفية','C') on conflict(id) do nothing;
insert into public.institutions(id,name_fr,name_ar,category) values ('10000000-0000-4000-8000-000000000004','Université Démo','الجامعة التجريبية','education') on conflict(id) do nothing;
insert into public.services(id,institution_id,name_fr,name_ar,ticket_prefix) values('20000000-0000-4000-8000-000000000040','10000000-0000-4000-8000-000000000004','Inscriptions','التسجيل','A') on conflict(id) do nothing;
insert into public.services(id,institution_id,name_fr,name_ar,ticket_prefix) values('20000000-0000-4000-8000-000000000041','10000000-0000-4000-8000-000000000004','Documents','الوثائق','B') on conflict(id) do nothing;
insert into public.services(id,institution_id,name_fr,name_ar,ticket_prefix) values('20000000-0000-4000-8000-000000000042','10000000-0000-4000-8000-000000000004','Assistance étudiante','مساعدة الطلاب','C') on conflict(id) do nothing;
commit;
