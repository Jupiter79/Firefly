$(document).ready(() => {
    var ranksSelector = $(".rank").clone();
    ranksSelector.find(`[selected]`).removeAttr("selected");

    $.get("/api/team", (results) => {
        {
            try {
                results.forEach(x => {
                    rCopy = ranksSelector.clone();
                    rCopy.find(`[value="${x.rank}"]`).attr("selected", true);

                    $("#table").append(`<tr><td class="user_id">${x.user_id}</td><td><input class="note" type="text" maxlength="100" autocomplete="off" class="form-control" placeholder="Note for this user e.g. Jupiter_79" value="${x.note}"></td><td><select class="form-select">${rCopy.html()}</select></td><td><button onclick="$(this).parent().parent().remove()" class="btn btn-danger kick">Remove</button></td></tr>`)
                });
            } catch(e) {}
        }

        var getChanges = (oldArray, newArray) => {
            if (JSON.stringify(oldArray) != JSON.stringify(newArray)) {
                var changes = [];

                oldArray.forEach(x => {
                    var user = newArray.find(y => y.user_id == x.user_id);

                    if (user != null) {
                        if (user.note != x.note || user.rank != x.rank) {
                            changes.push({ user_id: user.user_id, note: user.note, rank: user.rank })
                        }
                    } else {
                        changes.push({ user_id: x.user_id, rank: "delete" });
                    }
                });

                newArray.forEach(x => {
                    var user = oldArray.find(y => y.user_id == x.user_id);

                    if (!user) changes.push({ user_id: x.user_id, note: x.note, rank: x.rank });
                });

                return changes;
            } else return false;
        };

        var rankColor;

        $(".form-group").submit((e) => {
            var rCopy = ranksSelector.clone();

            var user_id = $("#team .userid").val();
            var rank = $("#team .rank").val();

            rCopy.find(`[value="${rank}"]`).attr("selected", true);

            if ($(`.user_id`).toArray().filter(x => $(x).text() == user_id).length == 0) {
                $.get(`/api/users/${user_id}`, (data) => {
                    if (data.status == 200) {
                        $(".team_form").append(`<tr><td class="user_id">${user_id}</td><td><input class="note" style="color: ${rankColor}" type="text" maxlength="100" autocomplete="off" class="form-control" placeholder="Note for this user e.g. Jupiter_79"></td><td><select class="form-select">${rCopy.html()}</select></td><td><button onclick="$(this).parent().parent().remove()" class="btn btn-danger kick">Remove</button></td></tr>`);
                        updateSelectors();
                    } else {
                        Swal.fire({
                            title: "Error!",
                            text: data.error,
                            icon: "error",
                            heightAuto: false
                        })
                    }
                });
            } else {
                Swal.fire({
                    title: "Error!",
                    html: "This user is already in the team!<br>Rather modify him!",
                    icon: "error",
                    heightAuto: false
                })
            }
        });

        $(".save").click(() => {
            var updated_team_members = $(".team_form").children().toArray().map(x => {
                var el = $(x);

                return { user_id: el.find(".user_id").text(), note: el.find(".note").val(), rank: el.find(`select`).val() };
            });

            var changes = getChanges(results, updated_team_members);
            if (changes) {
                $.ajax({
                    type: "POST",
                    url: "/api/team/update",
                    contentType: "application/json",
                    data: JSON.stringify(changes),
                    success: (data) => {
                        if (data.status == 200) {
                            location.reload();
                        } else {
                            Swal.fire({
                                title: "Error!",
                                text: data.error,
                                icon: "error",
                                heightAuto: false
                            });
                        }
                    }
                })
            } else {
                Swal.fire({
                    title: "Error!",
                    text: "No changes were detected!",
                    icon: "error",
                    heightAuto: false
                })
            }
        });

        $("select").change(function () {
            updateSelectors();
        });

        var updateSelectors = () => {
            $("select").toArray().forEach(x => {
                $(x).css("color", $(x).find(`[value=${$(x).val()}]`).css("color"));
            });
        };

        updateSelectors();

        $.get("/api/rank", (data) => {
            if (!["superadmin", "admin"].includes(data.rank)) {
                if (data.rank != "guest") {
                    ["#team", "td>button"].forEach(x => $(x).hide());
                    $("#tableWr").css("height", "100%");
                    ["input", "select"].forEach(x => $(x).attr("disabled", true))

                } else location.href = "/";
            } else if (data.rank == "admin") {
                $(".team_form").children().toArray().forEach(x => {
                    if (["superadmin", "admin"].includes($(x).find("select").val())) {
                        $(x).find("input, select, button").attr("disabled", true);

                        $(x).find(".kick").removeClass("btn-danger");
                        $(x).find(".kick").addClass("btn-secondary");
                    }
                });

                $("#ranks option:lt(4)").remove();
                $(".team_form tr select:not([disabled='disabled'])").toArray().forEach(x => {
                    $(x).find("option:lt(4)").remove();
                })
            }

            $("*:not(button):not(select):not(option)").css("color", data.color);
            rankColor = data.color;
        });
    });
});