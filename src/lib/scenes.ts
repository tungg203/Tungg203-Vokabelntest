export const activities = ['Luyện dịch phản xạ', 'Khẩu ngữ thông dụng', 'Phản xạ tình huống'];

// Each scene has three distinct prompts so the example never gives away the exercise.
export type Scene = {
  level: string;
  topic: string;
  pattern: string;
  usage: string;
  example: [german: string, meaning: string];
  translate: [prompt: string, hint: string, answer: string];
  apply: [prompt: string, answer: string];
  reply: [partner: string, task: string, hint: string, answer: string];
};

export const scenes: Scene[] = [
  {
    level:'A1', topic:'Quán cà phê', pattern:'Ich hätte gern + Akkusativ',
    usage:'Gọi món lịch sự. Dùng được khi nói với nhân viên hoặc viết lời nhắn đặt món.',
    example:['Ich hätte gern einen Tee.', 'Cho tôi một tách trà.'],
    translate:['Tôi muốn một ly cà phê sữa mang đi.', 'einen Milchkaffee · zum Mitnehmen', 'Ich hätte gern einen Milchkaffee zum Mitnehmen.'],
    apply:['Cho tôi một cốc nước lọc không ga.', 'Ich hätte gern ein Glas stilles Wasser.'],
    reply:['Was darf es für Sie sein?', 'Bạn đang ở quầy. Gọi một tách trà và một miếng bánh.', 'ein Stück Kuchen', 'Ich hätte gern einen Tee und ein Stück Kuchen.'],
  },
  {
    level:'A1', topic:'Siêu thị', pattern:'Brauchen Sie + Akkusativ?',
    usage:'Hỏi khách cần gì bằng cách xưng hô lịch sự Sie. Với bạn bè, dùng Brauchst du …?',
    example:['Brauchen Sie eine Tüte?', 'Anh/chị cần túi không ạ?'],
    translate:['Anh có cần biên lai không ạ?', 'der Kassenbon · brauchen', 'Brauchen Sie den Kassenbon?'],
    apply:['Chị có cần giúp đỡ không ạ?', 'Brauchen Sie Hilfe?'],
    reply:['Soll ich das als Geschenk einpacken?', 'Nhân viên đề nghị gói quà. Hãy đồng ý và cảm ơn.', 'gern · vielen Dank', 'Ja, gern. Vielen Dank!'],
  },
  {
    level:'A1', topic:'Hỏi đường', pattern:'Wo ist …?',
    usage:'Hỏi vị trí. Thêm Entschuldigung khi bắt chuyện với người lạ.',
    example:['Wo ist die Post?', 'Bưu điện ở đâu?'],
    translate:['Xin lỗi, nhà ga ở đâu ạ?', 'Entschuldigung · der Bahnhof', 'Entschuldigung, wo ist der Bahnhof?'],
    apply:['Hiệu thuốc gần nhất ở đâu?', 'Wo ist die nächste Apotheke?'],
    reply:['Suchen Sie etwas?', 'Bạn đang tìm trạm xe buýt. Hỏi người qua đường vị trí của trạm.', 'die Bushaltestelle', 'Ja, wo ist die Bushaltestelle?'],
  },
  {
    level:'A2', topic:'Bạn bè', pattern:'Warum + động từ + du nicht einfach …?',
    usage:'Gợi ý thân mật. Với động từ tách, đưa tiền tố xuống cuối câu.',
    example:['Warum rufst du nicht einfach an?', 'Sao cậu không gọi điện luôn đi?'],
    translate:['Sao cậu không nghỉ một ngày luôn đi?', 'sich einen Tag freinehmen', 'Warum nimmst du dir nicht einfach einen Tag frei?'],
    apply:['Sao cậu không đi xe buýt luôn đi?', 'Warum nimmst du nicht einfach den Bus?'],
    reply:['Ich bin so müde. Was soll ich machen?', 'Bạn của bạn đang mệt. Hãy gợi ý đi ngủ sớm hơn.', 'früher ins Bett gehen', 'Warum gehst du nicht einfach früher ins Bett?'],
  },
  {
    level:'A2', topic:'Đi tàu', pattern:'Ich muss … + động từ nguyên mẫu',
    usage:'Nói về điều cần làm. Động từ chỉ hành động đứng cuối câu.',
    example:['Ich muss in Köln umsteigen.', 'Tôi phải đổi tàu ở Köln.'],
    translate:['Tôi phải mua vé trước.', 'zuerst · eine Fahrkarte kaufen', 'Ich muss zuerst eine Fahrkarte kaufen.'],
    apply:['Tôi phải xuống ở đây.', 'Ich muss hier aussteigen.'],
    reply:['Wohin möchten Sie fahren?', 'Ở quầy vé, hãy nói bạn muốn đến Berlin và hỏi có phải đổi tàu không.', 'nach Berlin · umsteigen', 'Nach Berlin, bitte. Muss ich umsteigen?'],
  },
  {
    level:'A2', topic:'Khám bệnh', pattern:'Mir tut … weh / Mir tun … weh',
    usage:'Mô tả cơn đau. Chọn tut hay tun theo số ít hoặc số nhiều của bộ phận bị đau.',
    example:['Mir tut der Kopf weh.', 'Tôi đau đầu.'],
    translate:['Từ hôm qua tôi bị đau lưng.', 'seit gestern · der Rücken', 'Seit gestern tut mir der Rücken weh.'],
    apply:['Tôi bị đau cả hai chân.', 'Mir tun beide Beine weh.'],
    reply:['Was fehlt Ihnen?', 'Nói với bác sĩ rằng bạn bị đau họng từ sáng nay.', 'seit heute Morgen · der Hals', 'Mir tut seit heute Morgen der Hals weh.'],
  },
  {
    level:'B1', topic:'Công việc', pattern:'Wäre es möglich, … zu + động từ?',
    usage:'Đề nghị lịch sự, dùng được trong cuộc họp và email công việc.',
    example:['Wäre es möglich, früher anzufangen?', 'Có thể bắt đầu sớm hơn không?'],
    translate:['Liệu có thể dời cuộc họp sang thứ Sáu không?', 'die Besprechung · auf Freitag verschieben', 'Wäre es möglich, die Besprechung auf Freitag zu verschieben?'],
    apply:['Liệu có thể làm việc tại nhà vào ngày mai không?', 'Wäre es möglich, morgen von zu Hause aus zu arbeiten?'],
    reply:['Passt Ihnen der Termin um neun Uhr?', 'Từ chối lịch 9 giờ và đề nghị gặp lúc 11 giờ.', 'leider · stattdessen', 'Leider nicht. Wäre es möglich, uns stattdessen um elf Uhr zu treffen?'],
  },
  {
    level:'B1', topic:'Thuê nhà', pattern:'Könnten Sie mir sagen, ob …?',
    usage:'Hỏi gián tiếp một cách lịch sự. Động từ đã chia đứng cuối mệnh đề ob.',
    example:['Könnten Sie mir sagen, ob die Wohnung frei ist?', 'Cho tôi hỏi căn hộ còn trống không?'],
    translate:['Cho tôi hỏi tiền sưởi đã bao gồm trong giá thuê chưa?', 'Heizkosten · in der Miete enthalten sein', 'Könnten Sie mir sagen, ob die Heizkosten in der Miete enthalten sind?'],
    apply:['Cho tôi hỏi có được nuôi thú cưng không?', 'Könnten Sie mir sagen, ob Haustiere erlaubt sind?'],
    reply:['Haben Sie noch Fragen zur Wohnung?', 'Hỏi chủ nhà xem bạn có thể đến xem vào thứ Bảy không.', 'am Samstag · besichtigen', 'Ja, könnte ich die Wohnung am Samstag besichtigen?'],
  },
  {
    level:'B1', topic:'Chuyện thường ngày', pattern:'Mist, ich hab … vergessen!',
    usage:'Bộc lộ sự bực mình trong văn nói thân mật. Khi viết trang trọng, dùng ich habe và bỏ Mist.',
    example:['Mist, ich hab den Schlüssel vergessen!', 'Chết rồi, tớ quên chìa khóa!'],
    translate:['Chết rồi, tớ để quên ví ở nhà!', 'das Portemonnaie · zu Hause', 'Mist, ich hab mein Portemonnaie zu Hause vergessen!'],
    apply:['Chết rồi, tớ quên cuộc hẹn!', 'Mist, ich hab den Termin vergessen!'],
    reply:['Hast du die Tickets dabei?', 'Bạn quên vé ở nhà. Hãy xin lỗi và đề nghị quay lại lấy.', 'holen · schnell', 'Tut mir leid, ich hab die Tickets zu Hause vergessen. Ich hole sie schnell.'],
  },
  {
    level:'B2', topic:'Bất ngờ', pattern:'Kaum zu glauben, dass …',
    usage:'Diễn tả sự ngạc nhiên. Đặt động từ đã chia ở cuối mệnh đề dass.',
    example:['Kaum zu glauben, dass es schon Dezember ist!', 'Không ngờ đã tháng Mười Hai rồi!'],
    translate:['Thật khó tin là anh ấy lại nói như vậy!', 'er · so etwas sagen · Perfekt', 'Kaum zu glauben, dass er so etwas gesagt hat!'],
    apply:['Không ngờ cậu vẫn còn nhớ tớ!', 'Kaum zu glauben, dass du dich noch an mich erinnerst!'],
    reply:['Ich habe die Prüfung beim ersten Versuch bestanden!', 'Bày tỏ sự bất ngờ và chúc mừng người bạn vừa đỗ ngay lần đầu.', 'geschafft · Glückwunsch', 'Kaum zu glauben, dass du es auf Anhieb geschafft hast! Herzlichen Glückwunsch!'],
  },
  {
    level:'B2', topic:'Học nghề', pattern:'Es kommt darauf an, ob …',
    usage:'Nêu điều kiện quyết định câu trả lời. Trong văn nói thường rút gọn thành Kommt drauf an.',
    example:['Es kommt darauf an, ob wir Zeit haben.', 'Còn tùy chúng tôi có thời gian không.'],
    translate:['Còn tùy doanh nghiệp có chi trả học phí không.', 'der Betrieb · Kursgebühren übernehmen', 'Es kommt darauf an, ob der Betrieb die Kursgebühren übernimmt.'],
    apply:['Còn tùy tôi có được nghỉ hôm đó không.', 'Es kommt darauf an, ob ich an dem Tag frei habe.'],
    reply:['Können Sie nächste Woche die Frühschicht übernehmen?', 'Nói với quản lý rằng còn tùy lịch học nghề của bạn.', 'Stundenplan · Berufsschule', 'Das hängt von meinem Stundenplan an der Berufsschule ab.'],
  },
  {
    level:'B2', topic:'Đổi trả hàng', pattern:'Ich gehe davon aus, dass …',
    usage:'Nêu điều mình cho là đúng để đối phương xác nhận. Dùng được trong thư khiếu nại.',
    example:['Ich gehe davon aus, dass die Garantie noch gilt.', 'Tôi cho rằng bảo hành vẫn còn hiệu lực.'],
    translate:['Tôi cho rằng việc sửa chữa là miễn phí.', 'die Reparatur · kostenlos', 'Ich gehe davon aus, dass die Reparatur kostenlos ist.'],
    apply:['Tôi cho rằng tôi sẽ được hoàn tiền.', 'Ich gehe davon aus, dass ich mein Geld zurückbekomme.'],
    reply:['Möchten Sie einen Gutschein?', 'Từ chối phiếu mua hàng và đề nghị hoàn tiền vào tài khoản.', 'lieber · auf mein Konto', 'Nein, danke. Könnten Sie mir das Geld lieber auf mein Konto überweisen?'],
  },
  {
    level:'C1', topic:'Thảo luận', pattern:'So sehr ich …, so …',
    usage:'Nhượng bộ trước khi phản biện. Cấu trúc cân đối, hợp với tranh luận trang trọng.',
    example:['So sehr ich dich verstehe, so wenig kann ich dir helfen.', 'Dù rất hiểu cậu, tớ cũng chẳng giúp được bao nhiêu.'],
    translate:['Dù rất trân trọng đề xuất này, tôi vẫn hoài nghi tính khả thi của nó.', 'schätzen · an der Umsetzbarkeit zweifeln', 'So sehr ich diesen Vorschlag schätze, so sehr zweifle ich an seiner Umsetzbarkeit.'],
    apply:['Dù rất thích ý tưởng này, tôi vẫn thấy thời điểm chưa phù hợp.', 'So sehr mir die Idee gefällt, so ungeeignet finde ich den Zeitpunkt.'],
    reply:['Sollten wir das Projekt sofort starten?', 'Ghi nhận lợi ích nhưng đề nghị chờ đến khi ngân sách được duyệt.', 'Vorteile · Budget freigeben', 'Ich sehe die Vorteile, würde aber warten, bis das Budget freigegeben ist.'],
  },
  {
    level:'C1', topic:'Đàm phán', pattern:'Unter der Voraussetzung, dass …',
    usage:'Đặt điều kiện rõ ràng khi thương lượng. Nếu đưa điều kiện lên đầu, động từ chính theo ngay sau dấu phẩy.',
    example:['Unter der Voraussetzung, dass alle zustimmen, können wir beginnen.', 'Nếu tất cả đồng ý thì ta có thể bắt đầu.'],
    translate:['Tôi đồng ý với điều kiện thời hạn được gia hạn.', 'zustimmen · die Frist verlängern', 'Ich stimme unter der Voraussetzung zu, dass die Frist verlängert wird.'],
    apply:['Với điều kiện giá không đổi, chúng tôi sẽ ký.', 'Unter der Voraussetzung, dass der Preis gleich bleibt, unterschreiben wir.'],
    reply:['Würden Sie uns preislich entgegenkommen?', 'Đồng ý giảm giá nếu khách đặt ít nhất 100 sản phẩm.', 'Rabatt gewähren · mindestens 100 Stück', 'Wir können Ihnen einen Rabatt gewähren, sofern Sie mindestens 100 Stück bestellen.'],
  },
  {
    level:'C1', topic:'Phỏng vấn', pattern:'Was … angeht, …',
    usage:'Chuyển trọng tâm sang một khía cạnh cụ thể. Sau dấu phẩy là động từ chính.',
    example:['Was die Arbeitszeiten angeht, bin ich flexibel.', 'Về giờ làm thì tôi linh hoạt.'],
    translate:['Về kinh nghiệm quản lý, tôi đã từng dẫn dắt hai nhóm.', 'Führungserfahrung · zwei Teams leiten', 'Was meine Führungserfahrung angeht, habe ich bereits zwei Teams geleitet.'],
    apply:['Về mức lương, tôi sẵn sàng thương lượng.', 'Was das Gehalt angeht, bin ich verhandlungsbereit.'],
    reply:['Wie gehen Sie mit Konflikten im Team um?', 'Giải thích rằng bạn lắng nghe hai bên trước rồi cùng tìm giải pháp.', 'beide Seiten anhören · gemeinsam', 'Zunächst höre ich mir beide Seiten an. Anschließend suchen wir gemeinsam nach einer Lösung.'],
  },
];
